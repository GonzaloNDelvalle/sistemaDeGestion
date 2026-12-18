import "server-only";
import { db } from "@/lib/db";
import { buildCategoryTree } from "@/lib/categories";
import { emailConfigured, pushConfigured, vapidPublicKey } from "@/modules/avisos/channels";
import { getConexionData } from "@/modules/conector/queries";

export async function getAjustesData() {
  const [s, categories, sizes, colors, users, conexion, methods] = await Promise.all([
    db.settings.findUniqueOrThrow({ where: { id: "main" } }),
    db.category.findMany({ select: { id: true, name: true, parentId: true, _count: { select: { products: true } } } }),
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
    alertas: {
      pushStock: s.pushStock, pushWebSale: s.pushWebSale, pushWebIssue: s.pushWebIssue, emailDaily: s.emailDaily, emailDiffs: s.emailDiffs,
      dailySummaryHour: s.dailySummaryHour, dailySummaryEmail: s.dailySummaryEmail ?? "",
      pushReady: pushConfigured(), emailReady: emailConfigured(), publicKey: vapidPublicKey(),
      devices: await db.pushSubscription.count(), ownerEmails: users.filter((u) => u.role === "OWNER" && u.isActive).map((u) => u.email),
    },
    categories: buildCategoryTree(categories.map((c) => ({ id: c.id, name: c.name, parentId: c.parentId, products: c._count.products }))),
    sizes: sizes.map((x) => ({ id: x.id, name: x.name, used: x._count.variants > 0 })),
    colors: colors.map((x) => ({ id: x.id, name: x.name, hex: x.hexCode, used: x._count.variants > 0 })),
    users,
    conexion,
    methods: methods.map((m) => ({ id: m.id, name: m.name, list: m.priceType === "LIST", fee: Number(m.feePercent), active: m.isActive })),
  };
}
