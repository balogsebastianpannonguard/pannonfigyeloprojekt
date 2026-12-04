"use client";

import { useEffect, useState } from "react";
import { Menu, PanelLeftClose } from "lucide-react";

/**
 * Hamburger gomb: elrejti / visszahozza a bal oldali menüt, hogy az oldal a teljes szélességet kapja.
 * Csak azon az oldalon hat, ahol a gomb látszik – onnan elnavigálva a menü újra megjelenik.
 */
export function SidebarToggle() {
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (closed) root.dataset.sidebar = "closed";
    else delete root.dataset.sidebar;
    return () => {
      delete root.dataset.sidebar;
    };
  }, [closed]);

  const toggle = () => setClosed((value) => !value);

  const Icon = closed ? Menu : PanelLeftClose;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={closed}
      title={closed ? "Menü megnyitása" : "Menü bezárása (teljes képernyő)"}
      className="hidden size-11 shrink-0 place-items-center rounded-xl text-white/65 ring-1 ring-white/10 transition ring-inset hover:bg-white/8 hover:text-white lg:grid"
    >
      <Icon size={20} aria-hidden />
      <span className="sr-only">{closed ? "Menü megnyitása" : "Menü bezárása"}</span>
    </button>
  );
}
