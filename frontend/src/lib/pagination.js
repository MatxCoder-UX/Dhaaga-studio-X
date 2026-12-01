export const getPaginationItems = (currentPage, pageCount) => {
  if (pageCount <= 5) return Array.from({ length: pageCount }, (_, index) => index + 1)
  if (currentPage <= 3) return [1, 2, 3, 'end-ellipsis', pageCount]
  if (currentPage >= pageCount - 2) {
    return [1, 'start-ellipsis', pageCount - 2, pageCount - 1, pageCount]
  }
  return [
    1,
    'start-ellipsis',
    currentPage - 1,
    currentPage,
    currentPage + 1,
    'end-ellipsis',
    pageCount,
  ]
}
