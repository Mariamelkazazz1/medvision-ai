import { useEffect, useState } from "react";
import { ErrorBox } from "../components/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { User } from "../types";

const ROLES = ["researcher", "medical_professional", "administrator"];

export default function Profile() {
  const { user } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [err, setErr] = useState("");
  const isAdmin = user?.role === "administrator";
  useEffect(() => { if (isAdmin) api.users().then(setUsers).catch((e) => setErr(e.message)); }, [isAdmin]);
  if (!user) return null;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-5 py-12">
      <div className="glass p-8">
        <p className="eyebrow">Profile</p>
        <h1 className="h-display mt-2 text-3xl">{user.full_name}</h1>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          <div><dt className="label">Email</dt><dd>{user.email}</dd></div>
          <div><dt className="label">Role</dt><dd className="capitalize">{user.role.replace("_", " ")}</dd></div>
          <div><dt className="label">Member since</dt><dd>{new Date(user.created_at).toLocaleDateString()}</dd></div>
        </dl>
      </div>
      {isAdmin && (
        <div className="glass p-8">
          <h2 className="h-display text-xl">User management</h2>
          {err && <ErrorBox>{err}</ErrorBox>}
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-silver"><tr><th className="py-2">Name</th><th>Email</th><th>Role</th></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-t border-white/5">
                    <td className="py-2">{u.full_name}</td><td>{u.email}</td>
                    <td>
                      <select className="input !w-auto !py-1.5" value={u.role} aria-label={`Role for ${u.email}`}
                        onChange={async (e) => {
                          try { const n = await api.setRole(u.id, e.target.value); setUsers(users.map((x) => (x.id === n.id ? n : x))); }
                          catch (x: any) { setErr(x.message); }
                        }}>
                        {ROLES.map((r) => <option key={r} value={r}>{r.replace("_", " ")}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
