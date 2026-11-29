/**
 * Calendarios de vacunación infantil 2026 (Paraguay PAI y Brasil PNI) e hitos del desarrollo
 * de la Libreta de Salud del Niño y la Niña 2024 (MSPBS Paraguay).
 * Fuentes en /mnt/project-files/careapp/pediatria (esquema PY 2026, Calendário Nacional BR 2026).
 */

export interface VaccineDose {
  id: string;
  months: number;    // edad recomendada en meses (0 = al nacer)
  age: string;       // edad para mostrar
  name: string;
  note?: string;
  maxMonths?: number; // después de esta edad ya no se aplica (ej. rotavirus)
}

export const VACCINES_PY: VaccineDose[] = [
  { id: 'py-bcg', months: 0, age: 'Al nacer', name: 'BCG' },
  { id: 'py-hb0', months: 0, age: 'Al nacer', name: 'Hepatitis B (RN)', note: 'Idealmente en las primeras 12 horas.' },
  { id: 'py-rota1', months: 2, age: '2 meses', name: 'Rotavirus 1ª', maxMonths: 6 },
  { id: 'py-hexa1', months: 2, age: '2 meses', name: 'Hexavalente 1ª', note: 'DTPa + Hepatitis B + IPV + Hib.' },
  { id: 'py-pcv1', months: 2, age: '2 meses', name: 'Neumococo 13-valente 1ª' },
  { id: 'py-rota2', months: 4, age: '4 meses', name: 'Rotavirus 2ª', maxMonths: 8 },
  { id: 'py-hexa2', months: 4, age: '4 meses', name: 'Hexavalente 2ª' },
  { id: 'py-pcv2', months: 4, age: '4 meses', name: 'Neumococo 13-valente 2ª' },
  { id: 'py-hexa3', months: 6, age: '6 meses', name: 'Hexavalente 3ª' },
  { id: 'py-flu1', months: 6, age: '6 meses', name: 'Influenza (1ª vez: 2 dosis con 1 mes)', note: '6–35 meses: 0,25 mL. Repetir cada año.' },
  { id: 'py-pcv3', months: 12, age: '12 meses', name: 'Neumococo 13-valente refuerzo' },
  { id: 'py-spr1', months: 12, age: '12 meses', name: 'SPR 1ª (sarampión, paperas, rubéola)' },
  { id: 'py-fa', months: 12, age: '12 meses', name: 'Fiebre amarilla (dosis única)' },
  { id: 'py-var1', months: 15, age: '15 meses', name: 'Varicela 1ª' },
  { id: 'py-hepa', months: 15, age: '15 meses', name: 'Hepatitis A' },
  { id: 'py-hexa4', months: 18, age: '18 meses', name: 'Hexavalente refuerzo' },
  { id: 'py-spr2', months: 18, age: '18 meses', name: 'SPR 2ª' },
  { id: 'py-ipv4', months: 48, age: '4 años', name: 'IPV refuerzo' },
  { id: 'py-dpt4', months: 48, age: '4 años', name: 'DPT refuerzo' },
  { id: 'py-var2', months: 60, age: '5 años', name: 'Varicela 2ª' },
  { id: 'py-vph', months: 108, age: '9 a 14 años', name: 'VPH (dosis única)' },
  { id: 'py-tdpa', months: 108, age: '9 a 14 años', name: 'Tdpa' },
];

export const VACCINES_BR: VaccineDose[] = [
  { id: 'br-hb0', months: 0, age: 'Ao nascer', name: 'Hepatite B' },
  { id: 'br-bcg', months: 0, age: 'Ao nascer', name: 'BCG' },
  { id: 'br-penta1', months: 2, age: '2 meses', name: 'Penta 1ª (DTP+Hib+HB)' },
  { id: 'br-vip1', months: 2, age: '2 meses', name: 'VIP 1ª' },
  { id: 'br-rota1', months: 2, age: '2 meses', name: 'Rotavírus 1ª', note: 'Entre 1m15d e 11m29d.', maxMonths: 12 },
  { id: 'br-pcv1', months: 2, age: '2 meses', name: 'Pneumocócica 1ª' },
  { id: 'br-menc1', months: 3, age: '3 meses', name: 'Meningocócica C 1ª' },
  { id: 'br-penta2', months: 4, age: '4 meses', name: 'Penta 2ª' },
  { id: 'br-vip2', months: 4, age: '4 meses', name: 'VIP 2ª' },
  { id: 'br-rota2', months: 4, age: '4 meses', name: 'Rotavírus 2ª', note: 'Entre 3m15d e 23m29d; 60 dias após a 1ª.', maxMonths: 24 },
  { id: 'br-pcv2', months: 4, age: '4 meses', name: 'Pneumocócica 2ª' },
  { id: 'br-menc2', months: 5, age: '5 meses', name: 'Meningocócica C 2ª' },
  { id: 'br-penta3', months: 6, age: '6 meses', name: 'Penta 3ª' },
  { id: 'br-vip3', months: 6, age: '6 meses', name: 'VIP 3ª' },
  { id: 'br-flu1', months: 6, age: '6 meses', name: 'Influenza (1ª vez: 2 doses com 30 dias)', note: 'Todo ano dos 6 meses aos 5 anos.' },
  { id: 'br-cov1', months: 6, age: '6 meses', name: 'Covid-19 1ª' },
  { id: 'br-cov2', months: 7, age: '7 meses', name: 'Covid-19 2ª' },
  { id: 'br-cov3', months: 9, age: '9 meses', name: 'Covid-19 3ª' },
  { id: 'br-fa1', months: 9, age: '9 meses', name: 'Febre amarela' },
  { id: 'br-pcv3', months: 12, age: '12 meses', name: 'Pneumocócica 20-valente reforço' },
  { id: 'br-acwy', months: 12, age: '12 meses', name: 'Meningocócica ACWY' },
  { id: 'br-scr1', months: 12, age: '12 meses', name: 'Tríplice viral 1ª' },
  { id: 'br-dtp1', months: 15, age: '15 meses', name: 'DTP 1º reforço' },
  { id: 'br-vip4', months: 15, age: '15 meses', name: 'VIP 1º reforço' },
  { id: 'br-scr2', months: 15, age: '15 meses', name: 'Tríplice viral 2ª' },
  { id: 'br-var1', months: 15, age: '15 meses', name: 'Varicela 1ª' },
  { id: 'br-hepa', months: 15, age: '15 meses', name: 'Hepatite A' },
  { id: 'br-dtp2', months: 48, age: '4 anos', name: 'DTP 2º reforço' },
  { id: 'br-vip5', months: 48, age: '4 anos', name: 'VIP 2º reforço' },
  { id: 'br-var2', months: 48, age: '4 anos', name: 'Varicela 2ª' },
  { id: 'br-fa2', months: 48, age: '4 anos', name: 'Febre amarela reforço' },
  { id: 'br-hpv', months: 108, age: '9 anos', name: 'HPV4 (1 dose)', note: 'Em atraso até 14a11m29d.' },
];

export interface Milestone { group: string; months: number; items: string[]; }

/** Pautas del desarrollo: Libreta del Niño y la Niña 2024 (MSPBS). */
export const MILESTONES: Milestone[] = [
  { group: '0 a 1 mes', months: 1, items: ['Succiona vigorosamente', 'Responde a sonidos', 'Mira el rostro'] },
  { group: '1 a 2 meses', months: 2, items: ['Vocaliza (uuu, aaa)', 'Pedalea con las piernas', 'Manos abiertas', 'Sonrisa social'] },
  { group: '2 meses', months: 3, items: ['Mira el rostro de la otra persona', 'Sigue un objeto en la línea media', 'Eleva la cabeza boca abajo'] },
  { group: '4 meses', months: 4, items: ['Responde al examinador', 'Agarra objetos', 'Emite sonidos', 'Sostiene la cabeza'] },
  { group: '6 meses', months: 6, items: ['Intenta alcanzar un juguete', 'Lleva objetos a la boca', 'Localiza un sonido', 'Gira sobre su abdomen'] },
  { group: '9 meses', months: 9, items: ['Juega a taparse y descubrirse', 'Pasa objetos de una mano a otra', 'Duplica sílabas', 'Se sienta sin apoyo'] },
  { group: '12 meses', months: 12, items: ['Imita gestos (aplaudir)', 'Pinza pulgar-índice', 'Repite palabras', 'Camina con apoyo'] },
  { group: '15 meses', months: 15, items: ['Hace gestos a pedido', 'Pone cubos en un recipiente', 'Dice 1 palabra', 'Camina sin apoyo'] },
  { group: '18 meses', months: 18, items: ['Identifica 2 objetos', 'Garabatea', 'Dice 3 palabras', 'Camina para atrás'] },
  { group: '24 meses', months: 24, items: ['Se saca la ropa', 'Torre de 3 cubos', 'Señala 2 figuras', 'Patea una pelota'] },
  { group: '3 años', months: 36, items: ['Se para en un pie', 'Copia un círculo', 'Frases de 3–4 palabras', 'Controla esfínteres de día'] },
  { group: '4 años', months: 48, items: ['Salta en un pie', 'Baja escaleras alternando pies', 'Usa botones', 'Copia una cruz'] },
  { group: '5 a 9 años', months: 108, items: ['Recorta y colorea dentro del dibujo', 'Comprende reglas de juegos', 'Anda en bicicleta'] },
];

/** Edad en meses cumplidos a una fecha. */
export function ageMonths(birthIso?: string, at: Date = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(birthIso || '');
  if (!m) return null;
  let months = (at.getFullYear() - +m[1]) * 12 + (at.getMonth() + 1 - +m[2]);
  if (at.getDate() < +m[3]) months--;
  return months < 0 ? null : months;
}
