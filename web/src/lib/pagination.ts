export function pageRange(total: number, page: number, size: number): { after: number; limit: number } {
  if (![total, page, size].every(Number.isSafeInteger) || total < 0 || page < 0 || size < 1 || page * size >= total) {
    throw new Error('Page is out of range.');
  }
  return {
    after: Math.max(0, total - (page + 1) * size),
    limit: Math.min(size, total - page * size),
  };
}
