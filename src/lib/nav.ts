// Pantallas del sistema. `owner: true` = solo la dueña (la vendedora no las ve ni puede entrar).
export type NavItem = { href: string; label: string; icon: string; owner?: boolean; group?: string; hidden?: boolean; soon?: boolean };

export const NAV: NavItem[] = [
  { group: "Día a día", href: "/", label: "Inicio", icon: "⌂" },
  { href: "/venta", label: "Venta", icon: "＄" },
  { href: "/ventas", label: "Ventas realizadas", icon: "☰" },
  { href: "/stock", label: "Stock", icon: "▤" },
  { href: "/productos", label: "Productos", icon: "◫", owner: true },
  { href: "/clientas", label: "Clientas", icon: "☺" },
  { href: "/cambios", label: "Cambios y devoluciones", icon: "⇄" },
  { group: "Negocio", href: "/calculadora", label: "Calculadora", icon: "≈", owner: true, soon: true },
  { href: "/ganancias", label: "Ganancias", icon: "↗", owner: true, soon: true },
  { href: "/compras", label: "Compras", icon: "⊕", owner: true, soon: true },
  { href: "/gastos", label: "Gastos", icon: "⊖", owner: true, soon: true },
  { group: "Sistema", href: "/importar", label: "Importar y exportar", icon: "⇅", owner: true },
  { href: "/ajustes", label: "Ajustes", icon: "⚙", owner: true },
  { href: "/cuenta", label: "Mi cuenta", icon: "☺", hidden: true },
];
