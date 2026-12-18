// Contexto que el worker le pega adelante a cada mensaje del chat.
// Vive aparte de worker.js para poder probarlo solo:  node context.js

// Cuánto de la base de conocimiento se pega antes de recortarla.
const KB_BUDGET = Number(process.env.NEXUS_WORKER_KB_BUDGET || 20000);

function caracasToday() {
  const now = new Date();
  const fmt = (opts) =>
    new Intl.DateTimeFormat(opts.locale ?? "en-CA", {
      timeZone: "America/Caracas",
      ...opts,
    }).format(now);
  const weekday = fmt({ locale: "en-US", weekday: "short" });
  return {
    date: fmt({}),
    dayIndex: { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4 }[weekday] ?? null,
    legible: fmt({
      locale: "es-VE",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
  };
}

// Una tabla que todavía no existe (un módulo sin migrar) no debe tumbar
// el contexto completo: el resto igual vale la pena mandarlo.
async function rows(query) {
  try {
    const { data, error } = await query;
    return error ? [] : data ?? [];
  } catch {
    return [];
  }
}

// Arma el bloque que va delante de cada mensaje.
//
// Claude tiene herramientas para leer todo esto por su cuenta, pero un turno
// que no las llame contestaría a ciegas. Mandándoselo pegado al mensaje, la
// respuesta siempre sale de sus datos reales. La base de conocimiento va
// solo cuando la sesión es nueva, porque --resume ya la lleva en contexto.
export async function buildContext(supabase, includeKnowledge) {
  const today = caracasToday();
  const out = [`Hoy es ${today.legible}. Zona horaria: America/Caracas.`];

  const [
    projects,
    folders,
    docs,
    tasks,
  ] = await Promise.all([
      rows(supabase.from("personal_projects").select("*")),
      includeKnowledge
        ? rows(supabase.from("knowledge_folders").select("id,name,section").order("sort_order"))
        : [],
      includeKnowledge
        ? rows(
            supabase
              .from("knowledge_docs")
              .select("title,content,folder_id,section")
              .order("sort_order")
          )
        : [],
      rows(
        supabase
          .from("assistant_tasks")
          .select("title,status,priority,due_date")
          .neq("status", "hecha")
      ),
    ]);

  if (tasks.length) {
    const rank = { alta: 0, media: 1, baja: 2 };
    const list = [...tasks]
      .sort(
        (a, b) =>
          (rank[a.priority] ?? 1) - (rank[b.priority] ?? 1) ||
          (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999")
      )
      .slice(0, 10)
      .map(
        (t) =>
          `  [${t.status}] ${t.title} — prioridad ${t.priority}` +
          (t.due_date ? ` — límite ${t.due_date}${t.due_date < today.date ? " (VENCIDA)" : ""}` : "")
      );
    out.push(
      `TAREAS QUE ANDRÉS TE DEJÓ (pestaña Tareas; detalle con tasks_list, reporta avances con task_update):\n${list.join("\n")}` +
        (tasks.length > 10 ? `\n  …y ${tasks.length - 10} más.` : "")
    );
  }

  if (projects.length) {
    out.push(
      `PROYECTOS DE LA AGENCIA:\n${projects
        .map(
          (p) =>
            `  ${p.name}` +
            (p.client ? ` — cliente: ${p.client}` : "") +
            (p.budget ? ` — ${p.budget}` : "") +
            (p.payment_status ? ` — pago: ${p.payment_status}` : "")
        )
        .join("\n")}`
    );
  }

  // Only BRAIN goes into the chat context (Content has its own context docs,
  // read on demand with get_content_context).
  const brainDocs = docs.filter((d) => d.section === "brain");
  if (includeKnowledge && brainDocs.length) {
    const folderName = new Map(folders.map((f) => [f.id, f.name]));
    let kb = "";
    for (const d of brainDocs) {
      const where = d.folder_id ? folderName.get(d.folder_id) ?? "?" : "Sin carpeta";
      const entry = `\n### ${where} / ${d.title}\n${(d.content ?? "").trim()}\n`;
      if (kb.length + entry.length > KB_BUDGET) {
        kb += `\n(…resto de los documentos recortado; leelo con la herramienta brain.)\n`;
        break;
      }
      kb += entry;
    }
    out.push(`BRAIN (contexto de Andrés: quién es, su salud, su agencia, la universidad, sus finanzas):${kb}`);
  }

  return out.join("\n\n");
}


// Probar a mano:  node context.js
// Imprime exactamente el bloque que recibe Claude en cada mensaje.
if (import.meta.url === (await import("node:url")).pathToFileURL(process.argv[1]).href) {
  const [{ createClient }, { default: dotenv }] = await Promise.all([
    import("@supabase/supabase-js"),
    import("dotenv"),
  ]);
  dotenv.config({ path: new URL(".env", import.meta.url) });
  const sb = createClient(
    process.env.NEXUS_SUPABASE_URL,
    process.env.NEXUS_SUPABASE_ANON_KEY,
    { auth: { persistSession: false } }
  );
  const { error } = await sb.auth.signInWithPassword({
    email: process.env.NEXUS_EMAIL,
    password: process.env.NEXUS_PASSWORD,
  });
  if (error) throw new Error(error.message);
  console.log(await buildContext(sb, true));
}
