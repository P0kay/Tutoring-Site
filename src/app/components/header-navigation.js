"use client";

import { useState } from "react";
import Link from "next/link";

const baseLinkClass =
  "inline-flex items-center justify-center rounded-md border px-4 py-2 text-sm font-medium transition-all";
const standardLinkClass =
  `${baseLinkClass} border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-200 hover:shadow-sm`;
const primaryLinkClass =
  `${baseLinkClass} border-slate-900 bg-slate-900 text-white hover:-translate-y-px hover:bg-slate-700 hover:shadow-sm`;

export default function HeaderNavigation({ userType }) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const isAuthenticated = Boolean(userType);

  const links = [
    { href: "/", label: "Main page" },
    ...(userType === "admin"
      ? [{ href: "/admin-panel", label: "Admin panel" }]
      : []),
    ...(userType === "admin" || userType === "tutor"
      ? [{ href: "/tutor-panel", label: "Tutor panel" }]
      : []),
    ...(isAuthenticated
      ? [
        { href: "/my-profile", label: "My profile", primary: true },
      ]
      : [
        { href: "/signin", label: "Sign in" },
        { href: "/signup", label: "Sign up", primary: true },
      ]),
  ];

  function renderLinks(mobile = false) {
    return links.map(({ href, label, primary }) => (
      <Link
        key={href}
        href={href}
        onClick={mobile ? () => setIsMenuOpen(false) : undefined}
        className={`${primary ? primaryLinkClass : standardLinkClass} ${mobile ? "w-full justify-start" : ""
          }`}
      >
        {label}
      </Link>
    ));
  }

  return (
    <>
      <nav className="hidden items-center gap-3 lg:flex" aria-label="Main navigation">
        {xisAuthenticated &&
          <Link
            href='chat'
            className="inline-flex size-10 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-800 transition-colors hover:bg-slate-100"
            onClick={() => setIsMenuOpen((open) => !open)}>
            <img src="message.svg" />
          </Link>
        }
        {renderLinks()}
        {isAuthenticated && (
          <form action="/api/auth/signout" method="POST">
            <button
              type="submit"
              className={`${standardLinkClass} cursor-pointer text-red-400 hover:border-red-400 hover:bg-red-200`}
            >
              Sign out
            </button>
          </form>
        )}
      </nav>

      <div
        className="relative lg:hidden flex gap-4"
        onKeyDown={(event) => {
          if (event.key === "Escape") setIsMenuOpen();
        }}
      >
        <Link
          href='chat'
          className="inline-flex size-10 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-800 transition-colors hover:bg-slate-100"
          onClick={() => setIsMenuOpen((open) => !open)}>
          <img src="message.svg" />
        </Link>
        <button
          type="button"
          aria-label={isMenuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={isMenuOpen}
          aria-controls="mobile-navigation"
          onClick={() => setIsMenuOpen((open) => !open)}
          className="inline-flex size-10 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-800 transition-colors hover:bg-slate-100"
        >
          <img src={isMenuOpen ? 'fold.svg' : 'unfold.svg'} />
        </button>

        {isMenuOpen && (
          <nav
            id="mobile-navigation"
            aria-label="Main navigation"
            className="absolute right-0 top-full z-50 mt-2 grid w-56 gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-lg"
          >
            {renderLinks(true)}
            {isAuthenticated && (
              <form action="/api/auth/signout" method="POST">
                <button
                  type="submit"
                  className={`${standardLinkClass} w-full cursor-pointer justify-start text-red-400 hover:border-red-400 hover:bg-red-200`}
                >
                  Sign out
                </button>
              </form>
            )}
          </nav>
        )}
      </div>
    </>
  );
}
