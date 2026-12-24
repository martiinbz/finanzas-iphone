// iOS can discard the comma before React receives it on type="number".
export const decimalInput = {
  type: 'text',
  inputMode: 'decimal',
  pattern: '[0-9]+([.,][0-9]{1,2})?',
  title: 'Usa coma o punto y hasta dos decimales, sin separar los miles.',
};
export const unitsInput = (whole = false) => ({
  ...decimalInput,
  pattern: whole ? '[0-9]+' : '[0-9]+([.,][0-9]+)?',
  title: whole ? 'Introduce unidades enteras.' : 'Ejemplo: 0,660938',
});
export const decimalValue = (text) => Number(text.replace(',', '.'));
export const previewCents = (text) => Math.round(decimalValue(text) * 100) || 0;
