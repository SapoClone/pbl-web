import type { InventoryWarehouse } from "@/api/inventory/warehouses"

// An order only goes through an active warehouse of its own branch (inventory refuses any other)
export const warehousesOfBranch = (
  warehouses: InventoryWarehouse[],
  branchId: string
) =>
  warehouses.filter((w) => w.branchId === branchId && w.status !== "INACTIVE")

/** Why the warehouse list of the chosen branch is empty, or "" when it is not */
export const emptyWarehouseNotice = (
  options: InventoryWarehouse[],
  branchId: string,
  loading?: boolean,
  failed?: boolean
) => {
  if (failed) return "Không tải được danh sách kho. Vui lòng đóng và thử lại."
  if (loading) return "Đang tải danh sách kho..."
  if (!branchId || options.length > 0) return ""
  return "Chi nhánh này chưa có kho đang hoạt động. Hãy thêm kho cho chi nhánh trước khi kết nối."
}
