// Explicit work-record fields only. Display names never stand in for an email match.
export function ticketQuality(input) {
  const result = {};
  if (input.requestor !== undefined) {
    const value = input.requestor;
    if (!value || typeof value !== 'object' || Array.isArray(value)
      || Object.keys(value).some(key => !['name', 'email'].includes(key))
      || typeof value.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email.trim())
      || (value.name !== undefined && (typeof value.name !== 'string' || !value.name.trim()))) {
      throw new Error('requestor requires the IIQ requestor email and an optional name.');
    }
    result.requestor = { email: value.email.trim().toLowerCase(), ...(value.name ? { name: value.name.trim() } : {}) };
  }
  if (input.dueDate !== undefined) {
    if (typeof input.dueDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input.dueDate)
      || !Number.isFinite(Date.parse(input.dueDate)) || new Date(input.dueDate).toISOString().slice(0,10) !== input.dueDate) {
      throw new Error('dueDate must be an actual supplied deadline in YYYY-MM-DD format.');
    }
    result.dueDate = input.dueDate;
  }
  if (input.classification !== undefined) {
    const value = input.classification;
    const keys = ['board','type','subtype','item'];
    if (!value || typeof value !== 'object' || Array.isArray(value)
      || Object.keys(value).some(key => !keys.includes(key))
      || keys.some(key => typeof value[key] !== 'string' || !value[key].trim())) {
      throw new Error('classification requires exact board, type, subtype and item names.');
    }
    result.classification = Object.fromEntries(keys.map(key => [key,value[key].trim()]));
  }
  return result;
}
