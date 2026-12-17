import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "Méthode non autorisée." });

  const authorization = req.headers.get("Authorization");
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!authorization || !url || !anonKey || !serviceKey) return json(500, { error: "Configuration serveur incomplète." });

  const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
  const { data: authData, error: authError } = await userClient.auth.getUser();
  if (authError || !authData.user) return json(401, { error: "Session invalide." });

  let body: { companyId?: string; email?: string; role?: string };
  try { body = await req.json(); } catch { return json(400, { error: "Corps JSON invalide." }); }
  const companyId = body.companyId?.trim();
  const email = body.email?.trim().toLowerCase();
  const role = body.role?.trim() || "viewer";
  const allowedRoles = ["admin", "controller", "finance_manager", "department_manager", "viewer"];
  if (!companyId || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !allowedRoles.includes(role)) {
    return json(400, { error: "Entreprise, adresse e-mail valide et rôle autorisé requis." });
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: actorMembership, error: membershipError } = await admin
    .from("memberships").select("role,is_active").eq("company_id", companyId).eq("user_id", authData.user.id).maybeSingle();
  if (membershipError || !actorMembership?.is_active || !["owner", "admin"].includes(actorMembership.role)) {
    return json(403, { error: "Seuls le propriétaire ou un administrateur actif peuvent inviter des membres." });
  }
  if (actorMembership.role === "admin" && role === "admin") {
    return json(403, { error: "Un administrateur ne peut pas inviter un autre administrateur." });
  }

  let targetUser: { id: string } | null = null;
  for (let page = 1; page <= 20 && !targetUser; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return json(502, { error: "Impossible de vérifier le répertoire des utilisateurs." });
    const match = data.users.find((u) => u.email?.toLowerCase() === email);
    if (match) targetUser = { id: match.id };
    if (data.users.length < 1000) break;
  }

  let invitationSent = false;
  if (!targetUser) {
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { invited_company_id: companyId, invited_role: role },
    });
    if (error || !data.user) return json(502, { error: error?.message || "L’invitation e-mail n’a pas pu être créée. Vérifiez la configuration SMTP de Supabase." });
    targetUser = { id: data.user.id };
    invitationSent = true;
  }

  const { data: existingMembership, error: existingError } = await admin
    .from("memberships").select("id,is_active,role").eq("company_id", companyId).eq("user_id", targetUser.id).maybeSingle();
  if (existingError) return json(502, { error: "Impossible de vérifier le rattachement existant." });
  if (existingMembership?.is_active) {
    return json(200, { success: true, alreadyMember: true, email, role: existingMembership.role });
  }
  if (existingMembership && !existingMembership.is_active) {
    return json(409, { error: "Ce membre possède déjà un accès suspendu. Réactivez son accès dans la liste des membres." });
  }
  const { error: insertError } = await admin.from("memberships").insert(
    { company_id: companyId, user_id: targetUser.id, role, is_active: true },
  );
  if (insertError) return json(502, { error: "Le compte existe, mais son rattachement à l’entreprise a échoué : " + insertError.message });
  return json(200, { success: true, invitationSent, email, role });
});