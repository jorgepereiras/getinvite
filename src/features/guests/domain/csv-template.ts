/**
 * Plantilla oficial de importación (docs/architecture/guests.md §5). Sin
 * dependencias: también se descarga desde el navegador.
 */
export const CSV_TEMPLATE = [
  "grupo,pases,invitado,nino,principal,telefono,etiqueta",
  "Familia Hernández López,4,Roberto Hernández,,sí,55 1234 5678,Novia",
  "Familia Hernández López,4,Lucía López,,,,",
  "Familia Hernández López,4,Diego Hernández,sí,,,",
  "Andrea Ruiz,1,Andrea Ruiz,,,,Amigos",
  "Familia Soto,3,,,,55 8765 4321,Novio",
].join("\r\n");
