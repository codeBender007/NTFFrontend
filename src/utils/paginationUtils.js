export const DEFAULT_PAGE_SIZE = 10;

/**
 * Slices `rows` into the requested page of size `pageSize` while clamping `currentPage`.
 */
export const paginateRows = (
  rows = [],
  currentPage = 1,
  pageSize = DEFAULT_PAGE_SIZE
) => {
  const list = Array.isArray(rows) ? rows : [];
  const size = Math.max(1, Number(pageSize) || DEFAULT_PAGE_SIZE);
  const totalItems = list.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / size));
  const safeCurrentPage = Math.min(Math.max(1, Number(currentPage) || 1), totalPages);
  const startIndex = (safeCurrentPage - 1) * size;
  const endIndex = Math.min(startIndex + size, totalItems);

  return {
    totalItems,
    totalPages,
    safeCurrentPage,
    startIndex,
    endIndex,
    paginatedRows: list.slice(startIndex, startIndex + size),
  };
};

/**
 * Generates compact page number sequence with ellipsis markers (`"..."`).
 */
export const getPaginationRange = (safeCurrentPage, totalPages) => {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  if (safeCurrentPage <= 4) {
    return [1, 2, 3, 4, 5, "...", totalPages];
  }
  if (safeCurrentPage >= totalPages - 3) {
    return [
      1,
      "...",
      totalPages - 4,
      totalPages - 3,
      totalPages - 2,
      totalPages - 1,
      totalPages,
    ];
  }
  return [
    1,
    "...",
    safeCurrentPage - 1,
    safeCurrentPage,
    safeCurrentPage + 1,
    "...",
    totalPages,
  ];
};
