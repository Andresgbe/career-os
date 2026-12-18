// Official UCAB Ingeniería Informática curriculum map ("malla curricular"),
// Plan de Estudios Sept. 2026 (8 semesters, 241 UC total, 55 subjects).
// Subject IDs preserve the existing `grades_curriculum_progress` keys so prior
// saved progress in Supabase keeps working seamlessly.

export type CurriculumArea =
  | "fundamentos"
  | "logica"
  | "software"
  | "telematica"
  | "gerencial"
  | "integral"
  | "practicas"
  | "electivas"
  | "extension";

export type CurriculumModality = "P" | "V" | "P/V";

export type ConnectionType = "prelacion" | "correquisito";

export interface CurriculumSubject {
  id: string;
  code: string;
  name: string;
  uc: number;
  semester: number; // 1-8
  area: CurriculumArea;
  modality: CurriculumModality;
  minUC?: number; // "Prerrequisito por Unidades Crédito (UC)"
}

export interface CurriculumConnection {
  from: string;
  to: string;
  type: ConnectionType;
}

export const AREA_META: Record<CurriculumArea, { label: string; color: string }> = {
  fundamentos: { label: "Fundamentos de Ingeniería", color: "#0284c7" },
  logica: { label: "Lógica y Programación", color: "#65a30d" },
  software: { label: "Ingeniería de Software", color: "#db2777" },
  telematica: { label: "Telemática", color: "#ea580c" },
  gerencial: { label: "Formación Gerencial", color: "#0d9488" },
  integral: { label: "Formación Integral", color: "#eab308" },
  practicas: { label: "Prácticas Profesionales", color: "#9333ea" },
  electivas: { label: "Electivas", color: "#6d28d9" },
  extension: { label: "Extensión Social", color: "#64748b" },
};

export const SEMESTER_LABELS = [
  "Primer",
  "Segundo",
  "Tercer",
  "Cuarto",
  "Quinto",
  "Sexto",
  "Séptimo",
  "Octavo",
];

export const TOTAL_CURRICULUM_UC = 241;

export const CURRICULUM_SUBJECTS: CurriculumSubject[] = [
  // Semestre 01 (25 UC)
  { id: "s1-algebra-trig", code: "FING-02002", name: "Álgebra y Trigonometría", uc: 5, semester: 1, area: "fundamentos", modality: "P" },
  { id: "s1-competencia-textual", code: "UCAB-00009", name: "Competencia Textual en Español", uc: 5, semester: 1, area: "integral", modality: "P" },
  { id: "s1-ingles", code: "INFO-02030", name: "Inglés", uc: 3, semester: 1, area: "integral", modality: "P" },
  { id: "s1-logica", code: "INFO-02009", name: "Lógica", uc: 4, semester: 1, area: "logica", modality: "P" },
  { id: "s1-estrategia-proyeccion", code: "INFO-02032", name: "Estrategia y Proyección Profesional", uc: 5, semester: 1, area: "software", modality: "P" },
  { id: "s1-identidad-i", code: "UCAB-00001", name: "Identidad, Liderazgo y Compromiso I", uc: 3, semester: 1, area: "integral", modality: "P" },

  // Semestre 02 (31 UC, acum 56)
  { id: "s2-calculo-diferencial", code: "FING-02003", name: "Cálculo Diferencial", uc: 6, semester: 2, area: "fundamentos", modality: "P" },
  { id: "s2-algebra-lineal", code: "FING-02001", name: "Álgebra Lineal", uc: 5, semester: 2, area: "fundamentos", modality: "P" },
  { id: "s2-ingles-tecnico", code: "INFO-02026", name: "Inglés Técnico", uc: 4, semester: 2, area: "integral", modality: "V" },
  { id: "s2-matematicas-discretas", code: "INFO-02008", name: "Matemáticas Discretas", uc: 6, semester: 2, area: "logica", modality: "P" },
  { id: "s2-algoritmos-programacion", code: "INFO-02001", name: "Algoritmos y Programación", uc: 7, semester: 2, area: "logica", modality: "P" },
  { id: "s2-identidad-ii", code: "UCAB-00002", name: "Identidad, Liderazgo y Compromiso II", uc: 3, semester: 2, area: "integral", modality: "P" },

  // Semestre 03 (32 UC, acum 88)
  { id: "s3-calculo-integral", code: "FING-02004", name: "Cálculo Integral", uc: 5, semester: 3, area: "fundamentos", modality: "P" },
  { id: "s3-mecanica", code: "FING-02115", name: "Mecánica", uc: 6, semester: 3, area: "fundamentos", modality: "P" },
  { id: "s3-organizacion-computador", code: "INFO-02005", name: "Organización del Computador", uc: 5, semester: 3, area: "telematica", modality: "P" },
  { id: "s3-contabilidad-financiera", code: "FACE-00024", name: "Contabilidad Financiera", uc: 5, semester: 3, area: "gerencial", modality: "P", minUC: 40 },
  { id: "s3-algoritmos-estructuras-datos", code: "INFO-02002", name: "Algoritmos y Estructuras de Datos", uc: 7, semester: 3, area: "logica", modality: "P" },
  { id: "s3-sistemas-informacion", code: "INFO-02004", name: "Sistemas de Información", uc: 4, semester: 3, area: "software", modality: "P" },

  // Semestre 04 (33 UC, acum 121)
  { id: "s4-calculo-vectorial", code: "FING-02005", name: "Cálculo Vectorial", uc: 6, semester: 4, area: "fundamentos", modality: "P" },
  { id: "s4-probabilidad-estadistica", code: "FING-02011", name: "Probabilidad y Estadística", uc: 5, semester: 4, area: "gerencial", modality: "P" },
  { id: "s4-sistemas-operativos", code: "INFO-02010", name: "Sistemas Operativos", uc: 5, semester: 4, area: "telematica", modality: "P" },
  { id: "s4-ingenieria-economica", code: "FING-02016", name: "Ingeniería Económica", uc: 4, semester: 4, area: "gerencial", modality: "P" },
  { id: "s4-programacion-oo", code: "INFO-02003", name: "Programación Orientada a Objetos", uc: 5, semester: 4, area: "logica", modality: "P" },
  { id: "s4-ingenieria-software", code: "INFO-02007", name: "Ingeniería de Software", uc: 5, semester: 4, area: "software", modality: "P" },
  { id: "s4-ecologia-ambiente", code: "UCAB-00003", name: "Ecología, Ambiente y Sustentabilidad", uc: 3, semester: 4, area: "integral", modality: "P", minUC: 72 },

  // Semestre 05 (33 UC, acum 154)
  { id: "s5-ecuaciones-diferenciales", code: "FING-02006", name: "Ecuaciones Diferenciales Ordinarias", uc: 4, semester: 5, area: "fundamentos", modality: "P" },
  { id: "s5-electricidad-magnetismo", code: "FING-02107", name: "Electricidad y Magnetismo", uc: 6, semester: 5, area: "fundamentos", modality: "P" },
  { id: "s5-redes-comunicacion-datos", code: "INFO-02016", name: "Redes de Comunicación de Datos", uc: 6, semester: 5, area: "telematica", modality: "P" },
  { id: "s5-gestion-proyectos-software", code: "INFO-02013", name: "Gestión de Proyectos de Software", uc: 4, semester: 5, area: "software", modality: "V" },
  { id: "s5-topicos-especiales-programacion", code: "INFO-02011", name: "Tópicos Especiales de Programación", uc: 4, semester: 5, area: "logica", modality: "P" },
  { id: "s5-diseno-experiencia-usuario", code: "INFO-02014", name: "Diseño de Experiencia de Usuario", uc: 4, semester: 5, area: "software", modality: "P" },
  { id: "s5-sistemas-bases-datos", code: "INFO-02012", name: "Sistemas de Bases de Datos", uc: 5, semester: 5, area: "software", modality: "P", minUC: 105 },
  { id: "s5-curso-servicio-comunitario", code: "CUSC", name: "Curso Servicio Comunitario", uc: 0, semester: 5, area: "extension", modality: "P", minUC: 120 },
  { id: "s6-servicio-comunitario", code: "MISC", name: "Servicio Comunitario", uc: 0, semester: 5, area: "extension", modality: "P" },

  // Semestre 06 (30 UC, acum 184)
  { id: "s6-metodos-numericos", code: "FING-02010", name: "Métodos Numéricos", uc: 2, semester: 6, area: "fundamentos", modality: "P" },
  { id: "s6-arquitectura-computador-aplicada", code: "INFO-02015", name: "Arquitectura del Computador Aplicada", uc: 5, semester: 6, area: "telematica", modality: "P" },
  { id: "s6-ciberseguridad-ofensiva", code: "INFO-02021", name: "Ciberseguridad Ofensiva", uc: 5, semester: 6, area: "telematica", modality: "P" },
  { id: "s6-aseguramiento-calidad-software", code: "INFO-02019", name: "Aseguramiento de la Calidad del Software", uc: 4, semester: 6, area: "software", modality: "P" },
  { id: "s6-ingenieria-requisitos", code: "INFO-02018", name: "Ingeniería de Requisitos", uc: 4, semester: 6, area: "software", modality: "P" },
  { id: "s6-inteligencia-negocios", code: "INFO-02024", name: "Inteligencia de Negocios", uc: 3, semester: 6, area: "software", modality: "P" },
  { id: "s6-topicos-especiales-gestion-datos", code: "INFO-02017", name: "Tópicos Especiales para la Gestión de Datos", uc: 4, semester: 6, area: "software", modality: "P" },
  { id: "s6-innovacion-emprendimiento", code: "UCAB-00008", name: "Innovación y Emprendimiento", uc: 3, semester: 6, area: "integral", modality: "V", minUC: 138 },

  // Semestre 07 (34 UC, acum 218)
  { id: "s7-investigacion-operaciones", code: "INFO-02022", name: "Investigación de Operaciones", uc: 5, semester: 7, area: "gerencial", modality: "P" },
  { id: "s7-ia-aprendizaje-automatico", code: "INFO-02020", name: "Inteligencia Artificial: Aprendizaje Automático", uc: 4, semester: 7, area: "logica", modality: "P", minUC: 167 },
  { id: "s7-ciberseguridad-defensiva", code: "INFO-02023", name: "Ciberseguridad Defensiva", uc: 5, semester: 7, area: "telematica", modality: "P" },
  { id: "s7-computacion-nube", code: "INFO-02028", name: "Computación en la Nube", uc: 5, semester: 7, area: "telematica", modality: "P" },
  { id: "s7-desarrollo-software", code: "INFO-02025", name: "Desarrollo de Software", uc: 5, semester: 7, area: "software", modality: "P" },
  { id: "s7-pasantia", code: "INFO-0192", name: "Pasantía", uc: 4, semester: 7, area: "practicas", modality: "P/V" },
  { id: "s7-electiva-informatica", code: "FING-ELEC1", name: "Electiva (Informática)", uc: 3, semester: 7, area: "electivas", modality: "P/V", minUC: 172 },
  { id: "s7-electiva-complementaria", code: "FING-ELEC3", name: "Electiva (Complementaria)", uc: 3, semester: 7, area: "electivas", modality: "P/V", minUC: 138 },

  // Semestre 08 (23 UC, acum 241)
  { id: "s8-evaluacion-sistemas-informaticos", code: "INFO-02027", name: "Evaluación de Sistemas Informáticos", uc: 4, semester: 8, area: "gerencial", modality: "V" },
  { id: "s8-etica-profesional", code: "INFO-02094", name: "Ética Profesional", uc: 3, semester: 8, area: "integral", modality: "V", minUC: 207 },
  { id: "s8-arquitecturas-empresariales", code: "INFO-02029", name: "Arquitecturas Empresariales", uc: 4, semester: 8, area: "software", modality: "V", minUC: 207 },
  { id: "s7-curso-trabajo-grado", code: "INFO-ILCT", name: "Curso de Trabajo de Grado", uc: 0, semester: 8, area: "practicas", modality: "V" },
  { id: "s8-trabajo-grado", code: "INFO-ILTG", name: "Trabajo de Grado (TG)", uc: 12, semester: 8, area: "practicas", modality: "P/V" },
];

export const CURRICULUM_CONNECTIONS: CurriculumConnection[] = [
  // Math / Physics / Gerencial
  { from: "s1-algebra-trig", to: "s2-calculo-diferencial", type: "prelacion" },
  { from: "s1-algebra-trig", to: "s2-algebra-lineal", type: "prelacion" },
  { from: "s2-calculo-diferencial", to: "s3-calculo-integral", type: "prelacion" },
  { from: "s2-calculo-diferencial", to: "s3-mecanica", type: "prelacion" },
  { from: "s2-algebra-lineal", to: "s4-calculo-vectorial", type: "prelacion" },
  { from: "s3-calculo-integral", to: "s4-calculo-vectorial", type: "prelacion" },
  { from: "s3-calculo-integral", to: "s4-probabilidad-estadistica", type: "prelacion" },
  { from: "s4-calculo-vectorial", to: "s5-ecuaciones-diferenciales", type: "prelacion" },
  { from: "s4-calculo-vectorial", to: "s5-electricidad-magnetismo", type: "prelacion" },
  { from: "s3-mecanica", to: "s5-electricidad-magnetismo", type: "prelacion" },
  { from: "s5-ecuaciones-diferenciales", to: "s6-metodos-numericos", type: "prelacion" },
  { from: "s5-electricidad-magnetismo", to: "s6-arquitectura-computador-aplicada", type: "prelacion" },
  { from: "s6-metodos-numericos", to: "s7-investigacion-operaciones", type: "prelacion" },
  { from: "s4-probabilidad-estadistica", to: "s7-investigacion-operaciones", type: "prelacion" },
  { from: "s7-investigacion-operaciones", to: "s8-evaluacion-sistemas-informaticos", type: "prelacion" },
  { from: "s3-contabilidad-financiera", to: "s4-ingenieria-economica", type: "prelacion" },

  // Integral
  { from: "s1-ingles", to: "s2-ingles-tecnico", type: "prelacion" },
  { from: "s1-identidad-i", to: "s2-identidad-ii", type: "prelacion" },

  // Lógica / Programación / Telemática
  { from: "s1-logica", to: "s2-matematicas-discretas", type: "prelacion" },
  { from: "s1-logica", to: "s2-algoritmos-programacion", type: "prelacion" },
  { from: "s2-matematicas-discretas", to: "s3-organizacion-computador", type: "prelacion" },
  { from: "s2-matematicas-discretas", to: "s3-algoritmos-estructuras-datos", type: "prelacion" },
  { from: "s2-algoritmos-programacion", to: "s3-algoritmos-estructuras-datos", type: "prelacion" },
  { from: "s2-algoritmos-programacion", to: "s3-sistemas-informacion", type: "prelacion" },
  { from: "s3-organizacion-computador", to: "s4-sistemas-operativos", type: "prelacion" },
  { from: "s4-sistemas-operativos", to: "s5-redes-comunicacion-datos", type: "prelacion" },
  { from: "s5-redes-comunicacion-datos", to: "s6-ciberseguridad-ofensiva", type: "prelacion" },
  { from: "s6-ciberseguridad-ofensiva", to: "s7-ciberseguridad-defensiva", type: "prelacion" },
  { from: "s6-ciberseguridad-ofensiva", to: "s7-computacion-nube", type: "prelacion" },
  { from: "s3-algoritmos-estructuras-datos", to: "s4-programacion-oo", type: "prelacion" },
  { from: "s4-programacion-oo", to: "s5-topicos-especiales-programacion", type: "prelacion" },

  // Ingeniería de Software / Datos / Prácticas / Extensión
  { from: "s3-sistemas-informacion", to: "s4-ingenieria-software", type: "prelacion" },
  { from: "s4-ingenieria-software", to: "s5-gestion-proyectos-software", type: "prelacion" },
  { from: "s4-ingenieria-software", to: "s5-diseno-experiencia-usuario", type: "prelacion" },
  { from: "s5-gestion-proyectos-software", to: "s6-aseguramiento-calidad-software", type: "prelacion" },
  { from: "s5-topicos-especiales-programacion", to: "s6-ingenieria-requisitos", type: "prelacion" },
  { from: "s5-diseno-experiencia-usuario", to: "s7-desarrollo-software", type: "prelacion" },
  { from: "s5-sistemas-bases-datos", to: "s6-inteligencia-negocios", type: "prelacion" },
  { from: "s5-sistemas-bases-datos", to: "s6-topicos-especiales-gestion-datos", type: "prelacion" },
  { from: "s6-aseguramiento-calidad-software", to: "s7-desarrollo-software", type: "prelacion" },
  { from: "s6-ingenieria-requisitos", to: "s7-desarrollo-software", type: "prelacion" },
  { from: "s6-topicos-especiales-gestion-datos", to: "s7-desarrollo-software", type: "prelacion" },
  { from: "s6-inteligencia-negocios", to: "s7-pasantia", type: "prelacion" },
  { from: "s7-desarrollo-software", to: "s7-curso-trabajo-grado", type: "prelacion" },
  { from: "s7-pasantia", to: "s7-curso-trabajo-grado", type: "prelacion" },
  { from: "s7-pasantia", to: "s8-trabajo-grado", type: "prelacion" },
  { from: "s5-curso-servicio-comunitario", to: "s6-servicio-comunitario", type: "prelacion" },

  // Correquisitos (dashed)
  { from: "s4-programacion-oo", to: "s4-ingenieria-software", type: "correquisito" },
  { from: "s7-curso-trabajo-grado", to: "s8-trabajo-grado", type: "correquisito" },
];

export function getSemesterSubjects(semester: number): CurriculumSubject[] {
  return CURRICULUM_SUBJECTS.filter((s) => s.semester === semester);
}

export interface SemesterTotal {
  semester: number;
  uc: number;
  cumulative: number;
}

export function getSemesterTotals(): SemesterTotal[] {
  let cumulative = 0;
  return Array.from({ length: 8 }, (_, i) => {
    const semester = i + 1;
    const uc = getSemesterSubjects(semester).reduce((acc, s) => acc + s.uc, 0);
    cumulative += uc;
    return { semester, uc, cumulative };
  });
}

export function isSubjectUnlocked(
  subject: CurriculumSubject,
  statusMap: Map<string, string>,
  effectiveUC: number
): boolean {
  if (subject.minUC != null && effectiveUC < subject.minUC) return false;
  for (const conn of CURRICULUM_CONNECTIONS) {
    if (conn.to === subject.id && conn.type === "prelacion") {
      if (statusMap.get(conn.from) !== "seen") return false;
    }
  }
  return true;
}
