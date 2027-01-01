import {unitNumbering} from './unit-numbering.mjs';

const numbers = new Map(unitNumbering.courses.flatMap(({word, units}) =>
  Object.entries(units).map(([id, number]) => [id, `${word} ${number}`])));
const unitId = source => typeof source === 'string' ? source : source?.unitId ?? source?.context?.unitId ?? source?.unit_id;

// The number exactly as the textbook prints it, or '' when this unit has none recorded.
export const unitNumber = source => numbers.get(unitId(source)?.toLowerCase?.()) ?? '';

// A unit's name as people see it: the book's number, then the title. Every page uses this one function.
export function unitName(source, title = source?.unitTitleHy ?? source?.unitTitle) {
  const number = unitNumber(source);
  return number && title ? `${number}. ${title}` : title;
}

// Lists that always had a position number keep it for units whose book number is not recorded.
export const unitOptionName = unit => unitNumber(unit) ? unitName(unit) : `${unit.unitSequence}. ${unitName(unit)}`;
