const normalize = (value: string) => value.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("es");

/** RN-16: eliminar exige escribir el nombre del evento. Ignora mayúsculas y espacios repetidos (teclados móviles). */
export function confirmsEventName(typed: string, eventName: string): boolean {
  const expected = normalize(eventName);
  return expected.length > 0 && normalize(typed) === expected;
}
