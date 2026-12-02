import { Menu, X } from "lucide-react";
import { useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";

/** Anchor links on the landing page. Works from any route. */
function Anchor({ to, children, onClick }: { to: string; children: string; onClick?: () => void }) {
  const nav = useNavigate();
  const { pathname } = useLocation();
  return (
    <a href={`/#${to}`} onClick={(e) => {
      e.preventDefault(); onClick?.();
      const go = () => document.getElementById(to)?.scrollIntoView({ behavior: "smooth" });
      if (pathname === "/") go(); else { nav("/"); setTimeout(go, 120); }
    }} className="text-sm text-silver transition hover:text-cyan">{children}</a>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const close = () => setOpen(false);
  const link = ({ isActive }: { isActive: boolean }) => `text-sm transition hover:text-cyan ${isActive ? "text-cyan" : "text-silver"}`;

  const links = (
    <>
      <NavLink to="/" end className={link} onClick={close}>Home</NavLink>
      <NavLink to="/diagnostics" className={link} onClick={close}>AI Diagnostics</NavLink>
      <Anchor to="specialties" onClick={close}>Specialties</Anchor>
      <Anchor to="technology" onClick={close}>Technology</Anchor>
      <Anchor to="about" onClick={close}>About</Anchor>
      {user && <NavLink to="/dashboard" className={link} onClick={close}>Dashboard</NavLink>}
    </>
  );

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-50 border-b border-white/5 bg-obsidian/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5">
          <Link to="/" className="flex items-center gap-2" aria-label="MedVision AI home">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-cyan to-violet font-display text-sm font-bold text-navy">M</span>
            <span className="font-display text-lg font-semibold">MedVision <span className="text-cyan">AI</span></span>
          </Link>
          <nav className="hidden items-center gap-7 md:flex">{links}</nav>
          <div className="hidden items-center gap-3 md:flex">
            {user ? (
              <>
                <Link to="/profile" className="text-sm text-silver hover:text-cyan">{user.full_name}</Link>
                <button className="btn-ghost !py-2" onClick={() => { logout(); nav("/"); }}>Sign out</button>
              </>
            ) : <Link to="/signin" className="btn-primary !py-2">Sign In</Link>}
          </div>
          <button className="md:hidden" aria-label="Toggle menu" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
        </div>
        {open && (
          <div className="flex flex-col gap-4 border-t border-white/5 px-5 py-4 md:hidden">
            {links}
            {user ? <button className="btn-ghost" onClick={() => { logout(); close(); nav("/"); }}>Sign out</button>
              : <Link to="/signin" className="btn-primary" onClick={close}>Sign In</Link>}
          </div>
        )}
      </header>
      <main className="flex-1"><Outlet /></main>
      <footer className="border-t border-white/5 py-8 text-center text-xs text-silver">
        © {new Date().getFullYear()} MedVision AI — Intelligent Medical Imaging. Research &amp; decision-support only; not a medical device.
      </footer>
    </div>
  );
}
