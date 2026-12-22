export type UnitCategory = 'length' | 'mass' | 'temperature' | 'time' | 'area' | 'volume';

export type UnitDefinition = {
  id: string;
  label: string;
  symbol: string;
  /** Multiplier to the category's base unit; unused for temperature. */
  factor: number;
};

export const UNIT_DEFINITIONS = {
  length: [
    { id: 'millimeter', label: 'Millimeters', symbol: 'mm', factor: 0.001 },
    { id: 'centimeter', label: 'Centimeters', symbol: 'cm', factor: 0.01 },
    { id: 'meter', label: 'Meters', symbol: 'm', factor: 1 },
    { id: 'kilometer', label: 'Kilometers', symbol: 'km', factor: 1000 },
    { id: 'inch', label: 'Inches', symbol: 'in', factor: 0.0254 },
    { id: 'foot', label: 'Feet', symbol: 'ft', factor: 0.3048 },
    { id: 'yard', label: 'Yards', symbol: 'yd', factor: 0.9144 },
    { id: 'mile', label: 'Miles', symbol: 'mi', factor: 1609.344 },
  ],
  mass: [
    { id: 'milligram', label: 'Milligrams', symbol: 'mg', factor: 0.000001 },
    { id: 'gram', label: 'Grams', symbol: 'g', factor: 0.001 },
    { id: 'kilogram', label: 'Kilograms', symbol: 'kg', factor: 1 },
    { id: 'ounce', label: 'Ounces', symbol: 'oz', factor: 0.028349523125 },
    { id: 'pound', label: 'Pounds', symbol: 'lb', factor: 0.45359237 },
  ],
  temperature: [
    { id: 'celsius', label: 'Celsius', symbol: '°C', factor: 1 },
    { id: 'fahrenheit', label: 'Fahrenheit', symbol: '°F', factor: 1 },
    { id: 'kelvin', label: 'Kelvin', symbol: 'K', factor: 1 },
  ],
  time: [
    { id: 'millisecond', label: 'Milliseconds', symbol: 'ms', factor: 0.001 },
    { id: 'second', label: 'Seconds', symbol: 's', factor: 1 },
    { id: 'minute', label: 'Minutes', symbol: 'min', factor: 60 },
    { id: 'hour', label: 'Hours', symbol: 'hr', factor: 3600 },
    { id: 'day', label: 'Days', symbol: 'day', factor: 86_400 },
  ],
  area: [
    { id: 'square-centimeter', label: 'Square centimeters', symbol: 'cm²', factor: 0.0001 },
    { id: 'square-meter', label: 'Square meters', symbol: 'm²', factor: 1 },
    { id: 'square-kilometer', label: 'Square kilometers', symbol: 'km²', factor: 1_000_000 },
    { id: 'square-inch', label: 'Square inches', symbol: 'in²', factor: 0.00064516 },
    { id: 'square-foot', label: 'Square feet', symbol: 'ft²', factor: 0.09290304 },
    { id: 'acre', label: 'Acres', symbol: 'acre', factor: 4046.8564224 },
    { id: 'hectare', label: 'Hectares', symbol: 'ha', factor: 10_000 },
  ],
  volume: [
    { id: 'milliliter', label: 'Milliliters', symbol: 'mL', factor: 0.001 },
    { id: 'liter', label: 'Liters', symbol: 'L', factor: 1 },
    { id: 'cubic-meter', label: 'Cubic meters', symbol: 'm³', factor: 1000 },
    { id: 'teaspoon', label: 'US teaspoons', symbol: 'tsp', factor: 0.00492892159375 },
    { id: 'tablespoon', label: 'US tablespoons', symbol: 'tbsp', factor: 0.01478676478125 },
    { id: 'fluid-ounce', label: 'US fluid ounces', symbol: 'fl oz', factor: 0.0295735295625 },
    { id: 'cup', label: 'US cups', symbol: 'cup', factor: 0.2365882365 },
    { id: 'pint', label: 'US pints', symbol: 'pt', factor: 0.473176473 },
    { id: 'quart', label: 'US quarts', symbol: 'qt', factor: 0.946352946 },
    { id: 'gallon', label: 'US gallons', symbol: 'gal', factor: 3.785411784 },
  ],
} as const satisfies Record<UnitCategory, readonly UnitDefinition[]>;

export function getUnitsForCategory(category: UnitCategory): readonly UnitDefinition[] {
  return UNIT_DEFINITIONS[category];
}

const findUnit = (category: UnitCategory, id: string): UnitDefinition => {
  const unit = (UNIT_DEFINITIONS[category] as readonly UnitDefinition[]).find(
    (candidate) => candidate.id === id,
  );
  if (!unit) throw new RangeError(`Unknown ${category} unit: ${id}`);
  return unit;
};

const temperatureToKelvin = (value: number, unit: string): number => {
  switch (unit) {
    case 'celsius':
      return value + 273.15;
    case 'fahrenheit':
      return ((value - 32) * 5) / 9 + 273.15;
    case 'kelvin':
      return value;
    default:
      throw new RangeError(`Unknown temperature unit: ${unit}`);
  }
};

const kelvinToTemperature = (kelvin: number, unit: string): number => {
  switch (unit) {
    case 'celsius':
      return kelvin - 273.15;
    case 'fahrenheit':
      return ((kelvin - 273.15) * 9) / 5 + 32;
    case 'kelvin':
      return kelvin;
    default:
      throw new RangeError(`Unknown temperature unit: ${unit}`);
  }
};

export function convertUnit(
  value: number,
  category: UnitCategory,
  fromUnit: string,
  toUnit: string,
): number {
  if (!Number.isFinite(value)) throw new RangeError('Conversion value must be finite');
  findUnit(category, fromUnit);
  findUnit(category, toUnit);
  let result: number;
  if (category === 'temperature') {
    const kelvin = temperatureToKelvin(value, fromUnit);
    if (kelvin < 0) throw new RangeError('Temperature cannot be below absolute zero');
    result = kelvinToTemperature(kelvin, toUnit);
  } else {
    const from = findUnit(category, fromUnit);
    const to = findUnit(category, toUnit);
    result = (value * from.factor) / to.factor;
  }
  if (!Number.isFinite(result))
    throw new RangeError('Conversion result is outside the supported range');
  return result;
}
