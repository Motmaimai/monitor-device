/** Searchable text for the device drawer filter (device-shape agnostic). */
export const deviceSearchText = (item) =>
  [item?.hostname, item?.ip4, item?.username, item?.factory, item?.part, item?.last5Key]
    .filter(Boolean)
    .join(' ');
