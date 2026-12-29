import React, { useState } from "react";
import { Trash2, X } from "lucide-react";

// Exclusão definitiva da conta/workspace: apaga arquivos do Storage e todos
// os registros do dono nas tabelas do site (somente user_id = dono, nunca de
// outros usuários), depois encerra a sessão. O usuário do Supabase Auth em
// si só pode ser apagado com service role (chave secreta, nunca no front);
// sem dados e sem sessão, ele fica vazio e inacessível.
export async function deleteAccountData(supabase, { ownerId, sessionUserId, tables, documentsTable, bucket, pushTable }) {
  if (!supabase || !ownerId) throw new Error("Sessão não encontrada.");
  // 1) Arquivos enviados (Storage), a partir dos registros de documentos.
  const { data: docs, error: docsError } = await supabase
    .from(documentsTable).select("storage_path").eq("user_id", ownerId);
  if (docsError) throw new Error("Não foi possível listar seus arquivos: " + docsError.message);
  const paths = (docs || []).map((d) => d.storage_path).filter(Boolean);
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await supabase.storage.from(bucket).remove(paths.slice(i, i + 100));
    if (error) throw new Error("Não foi possível apagar seus arquivos: " + error.message);
  }
  // 2) Registros do workspace, tabela a tabela, só do dono.
  for (const table of tables) {
    const { error } = await supabase.from(table).delete().eq("user_id", ownerId);
    if (error) throw new Error(`Não foi possível apagar os dados de ${table}: ` + error.message);
    const { count, error: checkError } = await supabase
      .from(table).select("*", { count: "exact", head: true }).eq("user_id", ownerId);
    if (checkError) throw new Error("Não foi possível confirmar a exclusão: " + checkError.message);
    if (count > 0) throw new Error(`Ainda restaram registros em ${table}. Nada foi encerrado; tente de novo.`);
  }
  // 3) Inscrições de notificação push desta conta.
  if (pushTable && sessionUserId) {
    const { error } = await supabase.from(pushTable).delete().eq("user_id", sessionUserId);
    if (error) throw new Error("Não foi possível apagar as notificações: " + error.message);
  }
}

export default function DeleteAccountCard({ supabase, ownerId, sessionUserId, tables, documentsTable, bucket, pushTable, siteName }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const confirm = async () => {
    if (typed.trim() !== "EXCLUIR" || busy) return;
    setBusy(true); setError("");
    try {
      await deleteAccountData(supabase, { ownerId, sessionUserId, tables, documentsTable, bucket, pushTable });
      try { localStorage.clear(); sessionStorage.clear(); } catch {}
      await supabase.auth.signOut();
      window.location.replace("/");
    } catch (e) {
      setError(e.message || "Não foi possível excluir a conta.");
      setBusy(false);
    }
  };
  return (
    <>
      <article className="settings-action-card" style={{ borderColor: "rgba(220,38,38,.45)" }}>
        <div className="settings-action-icon" style={{ color: "#dc2626" }}><Trash2 size={22} /></div>
        <div>
          <b>Excluir conta definitivamente</b>
          <p>Apaga para sempre todos os seus dados do {siteName}: matérias, notas, frequência, arquivos, mural e planejamento. Não tem como recuperar.</p>
        </div>
        <button type="button" className="settings-action-button" style={{ background: "#dc2626", color: "#fff" }}
          onClick={() => { setOpen(true); setTyped(""); setError(""); }}>
          Excluir conta
        </button>
      </article>
      {open && (
        <div role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) setOpen(false); }}
          style={{ position: "fixed", inset: 0, zIndex: 200, background: "rgba(8,4,36,.62)", display: "grid", placeItems: "center", padding: 16 }}>
          <section role="dialog" aria-modal="true" aria-labelledby="delete-account-title"
            style={{ width: "min(440px,100%)", maxHeight: "calc(100dvh - 32px)", overflowY: "auto", background: "#fff", color: "#17122e", borderRadius: 24, padding: 24, boxShadow: "0 30px 80px rgba(0,0,0,.35)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: 12 }}>
              <h2 id="delete-account-title" style={{ margin: 0, fontSize: 22 }}>Excluir conta definitivamente?</h2>
              <button type="button" aria-label="Fechar" disabled={busy} onClick={() => setOpen(false)}
                style={{ border: 0, background: "transparent", cursor: "pointer", padding: 4 }}><X size={20} /></button>
            </div>
            <p style={{ lineHeight: 1.55 }}>
              Isso apaga <b>para sempre</b> todos os seus dados do {siteName} e encerra sua sessão.
              Não é possível desfazer nem recuperar depois.
            </p>
            <label style={{ display: "grid", gap: 8, fontWeight: 700 }}>
              Digite EXCLUIR para confirmar
              <input autoFocus value={typed} disabled={busy} autoComplete="off" autoCapitalize="characters"
                onChange={(e) => setTyped(e.target.value)} placeholder="EXCLUIR"
                style={{ width: "100%", boxSizing: "border-box", padding: "13px 14px", borderRadius: 14, border: "1.5px solid #c9c4e8", fontSize: 16, textTransform: "uppercase" }} />
            </label>
            {error && <p role="alert" style={{ color: "#b91c1c", fontWeight: 700, lineHeight: 1.45 }}>{error}</p>}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 18 }}>
              <button type="button" disabled={busy} onClick={() => setOpen(false)}
                style={{ flex: "1 1 140px", padding: "13px 16px", borderRadius: 999, border: "1.5px solid #c9c4e8", background: "#fff", fontWeight: 800, cursor: "pointer" }}>
                Cancelar
              </button>
              <button type="button" disabled={busy || typed.trim() !== "EXCLUIR"} onClick={confirm}
                style={{ flex: "1 1 180px", padding: "13px 16px", borderRadius: 999, border: 0, fontWeight: 800, color: "#fff",
                  background: typed.trim() === "EXCLUIR" && !busy ? "#dc2626" : "#f0a3a3", cursor: typed.trim() === "EXCLUIR" && !busy ? "pointer" : "not-allowed" }}>
                {busy ? "Excluindo…" : "Excluir para sempre"}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
