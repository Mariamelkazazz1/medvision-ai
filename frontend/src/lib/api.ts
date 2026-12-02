import type { Analysis, Specialty, Summary, User } from "../types";

const TOKEN_KEY = "mv_token";
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t: string | null) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}

function parseDetail(body: any, fallback: string): { message: string; code?: string } {
  const d = body?.detail;
  if (typeof d === "string") return { message: d };
  if (Array.isArray(d)) return { message: d.map((e) => e.msg ?? String(e)).join("; ") };
  if (d && typeof d === "object") return { message: d.message ?? fallback, code: d.code };
  return { message: fallback };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const t = getToken();
  if (t) headers.set("Authorization", `Bearer ${t}`);
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers });
  } catch {
    throw new ApiError(0, "Cannot reach the MedVision API. Check that the backend is running.");
  }
  if (!res.ok) {
    let body: any = null;
    try { body = await res.json(); } catch { /* non-JSON error */ }
    const { message, code } = parseDetail(body, `Request failed (${res.status})`);
    throw new ApiError(res.status, message, code);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

const json = (body: unknown): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const api = {
  register: (b: { email: string; full_name: string; password: string; role: string }) =>
    request<{ access_token: string; user: User }>("/api/auth/register", json(b)),
  login: (email: string, password: string) =>
    request<{ access_token: string; user: User }>("/api/auth/login", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ username: email, password }),
    }),
  me: () => request<User>("/api/auth/me"),
  users: () => request<User[]>("/api/auth/users"),
  setRole: (id: number, role: string) => request<User>(`/api/auth/users/${id}/role`, { ...json({ role }), method: "PATCH" }),
  specialties: () => request<Specialty[]>("/api/specialties"),
  specialty: (id: string) => request<Specialty>(`/api/specialties/${id}`),
  history: (specialty?: string) => request<Analysis[]>(`/api/analysis${specialty ? `?specialty=${specialty}` : ""}`),
  analysis: (id: number) => request<Analysis>(`/api/analysis/${id}`),
  deleteAnalysis: (id: number) => request<void>(`/api/analysis/${id}`, { method: "DELETE" }),
  summary: () => request<Summary>("/api/dashboard/summary"),
  contact: (b: { name: string; email: string; message: string }) => request<{ ok: boolean }>("/api/contact", json(b)),

  /** Upload with real progress (fetch has no upload progress, so XHR is used). */
  analyze(specialty: string, form: FormData, onProgress: (pct: number) => void): Promise<Analysis> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `/api/analysis/${specialty}`);
      const t = getToken();
      if (t) xhr.setRequestHeader("Authorization", `Bearer ${t}`);
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
      xhr.onerror = () => reject(new ApiError(0, "Upload failed: cannot reach the MedVision API."));
      xhr.onload = () => {
        let body: any = null;
        try { body = JSON.parse(xhr.responseText); } catch { /* ignore */ }
        if (xhr.status >= 200 && xhr.status < 300) return resolve(body);
        const { message, code } = parseDetail(body, `Analysis failed (${xhr.status})`);
        reject(new ApiError(xhr.status, message, code));
      };
      xhr.send(form);
    });
  },

  /** Images/PDFs need the bearer token, so they are fetched and turned into object URLs. */
  async blobUrl(path: string): Promise<string> {
    const res = await fetch(path, { headers: { Authorization: `Bearer ${getToken() ?? ""}` } });
    if (!res.ok) throw new ApiError(res.status, "Image not available");
    return URL.createObjectURL(await res.blob());
  },
  async downloadReport(id: number) {
    const res = await fetch(`/api/reports/${id}/pdf`, { headers: { Authorization: `Bearer ${getToken() ?? ""}` } });
    if (!res.ok) {
      let msg = "Report generation failed";
      try { msg = (await res.json()).detail ?? msg; } catch { /* ignore */ }
      throw new ApiError(res.status, msg);
    }
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement("a"), { href: url, download: `MedVision_Report_${String(id).padStart(6, "0")}.pdf` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  },
};
