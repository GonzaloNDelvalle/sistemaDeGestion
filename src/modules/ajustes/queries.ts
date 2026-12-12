import "server-only";
import { db } from "@/lib/db";
import { getConexionData } from "@/modules/conector/queries";

export async function getAjustesData() {
  const [s, categories, sizes, colors, users, conexion, methods] = await Promise.all([
    db.settings.findUniqueOrThrow({ where: { id: "main" } }),
    db.category.findMany({ where: { parentId: null }, orderBy: { name: "asc" }, include: { _count: { select: { products: true } } } }),
    db.size.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { _count: { select: { variants: true } } } }),
    db.color.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { variants: true } } } }),
    db.user.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true, email: true, role: true, isActive: true } }),
    getConexionData(),
    db.paymentMethod.findMany({ where: { isSystem: false, isStoreCredit: false }, orderBy: { sortOrder: "asc" } }),
  ]);
  return {
    general: {
      brandName: s.brandName, primaryColor: s.primaryColor, accentColor: s.accentColor,
      listSurchargePercent: Number(s.listSurchargePercent), lowMarginPercent: Number(s.lowMarginPercent),
      sellerMaxDiscount: Number(s.sellerMaxDiscount), sellerCanRefund: s.sellerCanRefund,
      defaultMinStock: s.defaultMinStock, skuPrefix: s.skuPrefix ?? "",
    },
    categories: categories.map((c) => ({ id: c.id, name: c.name, used: c._count.products > 0 })),
    sizes: sizes.map((x) => ({ id: x.id, name: x.name, used: x._count.variants > 0 })),
    colors: colors.map((x) => ({ id: x.id, name: x.name, hex: x.hexCode, used: x._count.variants > 0 })),
    users,
    conexion,
    methods: methods.map((m) => ({ id: m.id, name: m.name, list: m.priceType === "LIST", fee: Number(m.feePercent), active: m.isActive })),
  };
}
