// Locally bundled, educational PDFs. The platform Vite build prefixes module assets.
export const citizenshipDownloadableResources = Object.freeze([
  {
    id: 'writing-workbook',
    file: '/study-guides/immigra-writing-workbook-36-sentences.pdf',
    filename: 'IMMIGRA-Cuaderno-de-caligrafia-36-oraciones.pdf',
    icon: 'pencil',
    label: {es: 'Cuaderno de caligrafía', en: 'Handwriting workbook'},
    description: {
      es: 'Practica 36 oraciones en inglés con letras guía y renglones para escribir a mano.',
      en: 'Practice 36 English sentences with traceable letters and handwriting lines.',
    },
    detail: {es: 'PDF · 36 páginas · Carta · Instrucciones en español', en: 'PDF · 36 pages · US Letter · Spanish instructions'},
    source: {es: 'Material educativo IMMIGRA: testimonios y ejercicios basados en vocabulario oficial. No es un banco oficial de dictados.', en: 'IMMIGRA study material: reported experiences and exercises based on official vocabulary. Not an official dictation bank.'},
  },
  {
    id: 'official-civics-guide',
    file: '/study-guides/uscis-2025-civics-test-study-guide.pdf',
    filename: 'USCIS-2025-Civics-Test-Study-Guide.pdf',
    icon: 'notebook',
    label: {es: 'Guía oficial de civismo 2025', en: 'Official 2025 civics study guide'},
    description: {
      es: 'Consulta la guía de USCIS para el examen de civismo de 128 preguntas.',
      en: 'Use the USCIS study guide for the 128-question civics test.',
    },
    detail: {es: 'PDF · 19 páginas · Inglés', en: 'PDF · 19 pages · English'},
    source: {es: 'USCIS · M-1778 (09/25)', en: 'USCIS · M-1778 (09/25)'},
  },
]);
