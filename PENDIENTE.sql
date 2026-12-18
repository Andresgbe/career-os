


-- ============================================
-- BLOQUE 13 — LINKS PRIVADOS DE PROYECTO
-- ============================================
-- La sección "Privada" de la pestaña Links. Igual que las credenciales
-- privadas: tabla propia, cada fila la ve solo quien la creó.
create table if not exists project_private_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references personal_projects(id) on delete cascade,
  label text not null default '',
  url text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists project_private_links_project_idx
  on project_private_links (user_id, project_id, sort_order);

alter table project_private_links enable row level security;

drop policy if exists "nexus read" on project_private_links;
drop policy if exists "nexus insert" on project_private_links;
drop policy if exists "nexus update" on project_private_links;
drop policy if exists "nexus delete" on project_private_links;
create policy "nexus read" on project_private_links for select using (auth.uid() = user_id);
create policy "nexus insert" on project_private_links for insert with check (auth.uid() = user_id);
create policy "nexus update" on project_private_links for update using (auth.uid() = user_id);
create policy "nexus delete" on project_private_links for delete using (auth.uid() = user_id);


-- ============================================================
-- BLOQUE 14 — EXPEDIENTE DEL PROYECTO (contratos, documentos, notas y pagos)
--
-- Bloques que crea el admin dentro de cada proyecto. Cada uno tiene su propio
-- interruptor visible_to_client. Mientras esté apagado, el cliente no recibe
-- ni la fila de la base de datos.
--
-- Solo el admin escribe, aunque el cliente tenga permiso de editar el
-- proyecto. El cliente únicamente lee lo que se le muestre.
--
-- El bucket es PRIVADO: un contrato no debe quedar accesible con solo tener
-- el link. Los archivos se bajan con una URL firmada que vence enseguida.
--
-- Sin bloques DO: en este editor no se ejecutan.
-- ============================================================

create table if not exists project_dossier_sections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references personal_projects(id) on delete cascade,
  title text not null default '',
  kind text not null default 'content' check (kind in ('content', 'payments')),
  body text not null default '',
  files jsonb not null default '[]'::jsonb,
  visible_to_client boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists project_dossier_sections_project_idx
  on project_dossier_sections (project_id, sort_order);

create table if not exists project_dossier_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  section_id uuid not null references project_dossier_sections(id) on delete cascade,
  concept text not null default '',
  amount numeric not null default 0,
  currency text not null default 'USD',
  date date,
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists project_dossier_payments_section_idx
  on project_dossier_payments (section_id, date);

alter table project_dossier_sections enable row level security;
alter table project_dossier_payments enable row level security;

drop policy if exists "nexus read" on project_dossier_sections;
drop policy if exists "nexus insert" on project_dossier_sections;
drop policy if exists "nexus update" on project_dossier_sections;
drop policy if exists "nexus delete" on project_dossier_sections;
create policy "nexus read" on project_dossier_sections for select
  using (
    public.nexus_is_admin()
    or (visible_to_client and public.nexus_can_view('projects') and public.nexus_can_see_project(project_id))
  );
create policy "nexus insert" on project_dossier_sections for insert
  with check (user_id = auth.uid() and public.nexus_is_admin());
create policy "nexus update" on project_dossier_sections for update
  using (public.nexus_is_admin());
create policy "nexus delete" on project_dossier_sections for delete
  using (public.nexus_is_admin());

drop policy if exists "nexus read" on project_dossier_payments;
drop policy if exists "nexus insert" on project_dossier_payments;
drop policy if exists "nexus update" on project_dossier_payments;
drop policy if exists "nexus delete" on project_dossier_payments;
create policy "nexus read" on project_dossier_payments for select
  using (
    public.nexus_is_admin()
    or exists (
      select 1 from project_dossier_sections s
      where s.id = section_id
        and s.visible_to_client
        and public.nexus_can_view('projects')
        and public.nexus_can_see_project(s.project_id)
    )
  );
create policy "nexus insert" on project_dossier_payments for insert
  with check (user_id = auth.uid() and public.nexus_is_admin());
create policy "nexus update" on project_dossier_payments for update
  using (public.nexus_is_admin());
create policy "nexus delete" on project_dossier_payments for delete
  using (public.nexus_is_admin());

-- Archivos: <project_id>/<section_id>/<archivo>
insert into storage.buckets (id, name, public)
values ('project-dossier', 'project-dossier', false)
on conflict (id) do update set public = false;

drop policy if exists "project-dossier read" on storage.objects;
drop policy if exists "project-dossier insert" on storage.objects;
drop policy if exists "project-dossier update" on storage.objects;
drop policy if exists "project-dossier delete" on storage.objects;
create policy "project-dossier read" on storage.objects for select
  using (
    bucket_id = 'project-dossier'
    and (
      public.nexus_is_admin()
      or exists (
        select 1 from public.project_dossier_sections s
        where s.id::text = (storage.foldername(name))[2]
          and s.visible_to_client
          and public.nexus_can_view('projects')
          and public.nexus_can_see_project(s.project_id)
      )
    )
  );
create policy "project-dossier insert" on storage.objects for insert
  with check (bucket_id = 'project-dossier' and public.nexus_is_admin());
create policy "project-dossier update" on storage.objects for update
  using (bucket_id = 'project-dossier' and public.nexus_is_admin());
create policy "project-dossier delete" on storage.objects for delete
  using (bucket_id = 'project-dossier' and public.nexus_is_admin());


-- ============================================================
-- BLOQUE 15 — INTERRUPTOR GENERAL DEL EXPEDIENTE
--
-- Muestra u oculta la pestaña completa por proyecto. El cliente ve un bloque
-- solo si este interruptor está encendido Y ese bloque también lo está.
-- Sin fila = oculto.
--
-- Va en su propia tabla y no en personal_projects porque un cliente con
-- permiso de editar puede modificar la fila del proyecto. Esta solo la
-- escribe el admin.
-- ============================================================

create table if not exists project_dossier_settings (
  project_id uuid primary key references personal_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  visible boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table project_dossier_settings enable row level security;

drop policy if exists "nexus read" on project_dossier_settings;
drop policy if exists "nexus insert" on project_dossier_settings;
drop policy if exists "nexus update" on project_dossier_settings;
drop policy if exists "nexus delete" on project_dossier_settings;
create policy "nexus read" on project_dossier_settings for select
  using (
    public.nexus_is_admin()
    or (public.nexus_can_view('projects') and public.nexus_can_see_project(project_id))
  );
create policy "nexus insert" on project_dossier_settings for insert
  with check (user_id = auth.uid() and public.nexus_is_admin());
create policy "nexus update" on project_dossier_settings for update
  using (public.nexus_is_admin());
create policy "nexus delete" on project_dossier_settings for delete
  using (public.nexus_is_admin());

drop policy if exists "nexus read" on project_dossier_sections;
create policy "nexus read" on project_dossier_sections for select
  using (
    public.nexus_is_admin()
    or (
      visible_to_client
      and public.nexus_can_view('projects')
      and public.nexus_can_see_project(project_id)
      and exists (
        select 1 from project_dossier_settings c
        where c.project_id = project_dossier_sections.project_id and c.visible
      )
    )
  );

drop policy if exists "nexus read" on project_dossier_payments;
create policy "nexus read" on project_dossier_payments for select
  using (
    public.nexus_is_admin()
    or exists (
      select 1 from project_dossier_sections s
      join project_dossier_settings c on c.project_id = s.project_id
      where s.id = section_id
        and c.visible
        and s.visible_to_client
        and public.nexus_can_view('projects')
        and public.nexus_can_see_project(s.project_id)
    )
  );

drop policy if exists "project-dossier read" on storage.objects;
create policy "project-dossier read" on storage.objects for select
  using (
    bucket_id = 'project-dossier'
    and (
      public.nexus_is_admin()
      or exists (
        select 1 from public.project_dossier_sections s
        join public.project_dossier_settings c on c.project_id = s.project_id
        where s.id::text = (storage.foldername(name))[2]
          and c.visible
          and s.visible_to_client
          and public.nexus_can_view('projects')
          and public.nexus_can_see_project(s.project_id)
      )
    )
  );


-- ============================================================
-- BLOQUE 16 — COMPROBANTES EN LOS PAGOS DEL EXPEDIENTE
--
-- Cada pago puede llevar archivos adjuntos, en el mismo bucket privado y con
-- las mismas reglas de lectura que el resto del bloque.
-- La columna status queda sin usar: la app ya no la lee ni la escribe.
-- ============================================================

alter table project_dossier_payments
  add column if not exists files jsonb not null default '[]'::jsonb;


-- ============================================================
-- BLOQUE 17 — MONTO TOTAL EN LOS BLOQUES DE PAGOS DEL EXPEDIENTE
--
-- El admin pone cuánto vale el proyecto; lo pendiente no se guarda, se
-- calcula restando los pagos registrados en esa misma moneda.
-- ============================================================

alter table project_dossier_sections
  add column if not exists total_amount numeric,
  add column if not exists total_currency text not null default 'USD';


-- ============================================================
-- BLOQUE 18 — CONTENT STUDIO: PLANNER SEMANAL
--
-- Cada idea de contenido puede tener un día de publicación
-- (scheduled_date). La semana ISO a la que pertenece se calcula de esa
-- fecha, así que no hay FK a la semana: mover una pieza de día es cambiar
-- solo la fecha. Sin fecha = queda en el banco de ideas.
--
-- content_weeks guarda el plan de cada semana (tema, brief para la IA,
-- estado borrador / aprobada / completada). Una fila por usuario y semana;
-- se crea la primera vez que tocas algo de esa semana.
-- ============================================================

alter table content_ideas
  add column if not exists hook text not null default '',
  add column if not exists format text not null default '',
  add column if not exists scheduled_date date,
  add column if not exists schedule_order integer not null default 0;

create index if not exists content_ideas_scheduled_idx
  on content_ideas (user_id, scheduled_date);

create table if not exists content_weeks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_key text not null check (week_key ~ '^\d{4}-W\d{2}$'),
  title text not null default '',
  goal text not null default '',
  notes text not null default '',
  status text not null default 'draft' check (status in ('draft', 'approved', 'done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_key)
);

alter table content_weeks enable row level security;

drop policy if exists "nexus read" on content_weeks;
drop policy if exists "nexus insert" on content_weeks;
drop policy if exists "nexus update" on content_weeks;
drop policy if exists "nexus delete" on content_weeks;
create policy "nexus read" on content_weeks for select
  using (user_id = auth.uid() or public.nexus_can_view('content'));
create policy "nexus insert" on content_weeks for insert
  with check (user_id = auth.uid() and (public.nexus_is_admin() or public.nexus_can_edit('content')));
create policy "nexus update" on content_weeks for update
  using (user_id = auth.uid() or public.nexus_can_edit('content'));
create policy "nexus delete" on content_weeks for delete
  using (user_id = auth.uid());


-- ============================================================
-- BLOQUE 19 — CONTEXTO IA POR MÓDULO (pestaña "Contexto IA" de Content)
--
-- Las carpetas y documentos markdown de Knowledge ahora tienen un ámbito:
-- section = '' es la base general (página Knowledge); section = '<módulo>'
-- son las carpetas de contexto de ese módulo (hoy: 'content'). Misma tabla,
-- mismas policies; la IA las lee con get_content_context por MCP.
-- ============================================================

alter table knowledge_folders
  add column if not exists section text not null default '';

alter table knowledge_docs
  add column if not exists section text not null default '';

create index if not exists knowledge_folders_section_idx
  on knowledge_folders (user_id, section);
create index if not exists knowledge_docs_section_idx
  on knowledge_docs (user_id, section);


-- ⚠️ EN PAUSA (14 nov 2026): no correr todavía. Crea las categorías
-- "Vende tu servicio", "IA sin humo" e "IA explicada fácil", que chocan con
-- la propuesta de pilares (B8). La guía "Estilo de videos cortos" de este
-- bloque ya se cargó directo en el AI context. Decidir B8 primero y
-- rehacer este bloque con las categorías que queden.
-- ============================================================
-- BLOQUE 21 — 30 IDEAS DE VIDEOS + GUÍA DE ESTILO "TONO HUMANO"
--
-- Requiere los BLOQUES 18 y 19. Se puede volver a correr: no duplica
-- (las ideas se reconocen por título, la guía se actualiza).
--   1. Categorías del tablero: "Vende tu servicio", "IA sin humo",
--      "IA explicada fácil" (si no existen).
--   2. 30 ideas de reels en el banco de ideas (sin fecha), con hook,
--      descripción con ejemplo de la vida real y cierre, formato Reel.
--   3. Documento "Estilo de videos cortos" en la carpeta "Marca y voz" del
--      Contexto IA de Content (crea la carpeta si no existe).
-- ============================================================

-- 1. Categorías
with owner as (
  select user_id from app_profiles
  where role = 'admin' and active
  order by created_at
  limit 1
),
cats(name, color, n) as (values
    ('Vende tu servicio', '#E8703A', 0),
    ('IA sin humo', '#4C7C82', 1),
    ('IA explicada fácil', '#8b5cf6', 2)
),
base as (
  select coalesce(max(c.sort_order), -1) + 1 as start
  from content_categories c join owner o on o.user_id = c.user_id
)
insert into content_categories (user_id, name, color, sort_order)
select o.user_id, cats.name, cats.color, base.start + cats.n
from cats cross join owner o cross join base
where not exists (
  select 1 from content_categories c
  where c.user_id = o.user_id and lower(c.name) = lower(cats.name)
);

-- 2. Ideas
with owner as (
  select user_id from app_profiles
  where role = 'admin' and active
  order by created_at
  limit 1
),
ideas(n, category, title, hook, description) as (values
    (0, 'Vende tu servicio', 'La desventaja de ser vibecoder', 'Hacer una app con IA en un fin de semana es fácil. Que no se caiga es otra historia.', 'Ejemplo: construir sin saber es como levantar un edificio sin planos. Se ve bien en la foto, pero cuando le pones el segundo piso (más usuarios, más datos) se viene abajo. Con 10 usuarios funciona; con 1.000 se cae. Cierre: si tu negocio depende de ese sistema, mejor alguien que sepa poner las bases.'),
    (1, 'Vende tu servicio', 'Tu app hecha con IA tiene la puerta abierta', 'Tu app funciona perfecto… y cualquiera puede entrar.', 'Ejemplo: una casa preciosa con la llave debajo del tapete. Muchas apps hechas con IA dejan las claves a la vista o la base de datos sin candado. No se nota hasta que alguien entra. Cierre: antes de lanzar, que alguien revise las cerraduras.'),
    (2, 'Vende tu servicio', 'Lo barato sale caro (también en software)', 'Te ahorraste 300 dólares y ahora te toca pagar 3.000.', 'Ejemplo: el plomero que arregla el tubo con teipe. Aguanta hoy, explota mañana y el arreglo sale el triple. Rehacer un sistema mal hecho cuesta más que hacerlo bien desde el principio. Cierre: barato no es lo mismo que económico.'),
    (3, 'Vende tu servicio', 'Si tu negocio vive en un Excel, tienes un problema', '¿Todo tu negocio está en una hoja de Excel? Te cuento por qué eso da miedo.', 'Ejemplo: guardar todos tus ahorros debajo del colchón. Funciona… hasta que alguien borra una fila sin querer, el archivo se daña o dos personas lo editan a la vez. Cierre: un sistema con base de datos es la cuenta del banco de tu información.'),
    (4, 'Vende tu servicio', 'Cuánto tiempo pierdes copiando y pegando', 'Si haces lo mismo todos los días a la misma hora, eso lo puede hacer un robot.', 'Ejemplo: lavar la ropa a mano teniendo una lavadora en la casa. Cuenta: una hora al día pasando datos de un lado a otro son 22 horas al mes, casi tres días de trabajo. Cierre: eso se automatiza y tú haces lo que de verdad importa.'),
    (5, 'Vende tu servicio', 'Automatizar no es despedir gente', '¿Automatizar es botar empleados? No. Y te explico por qué.', 'Ejemplo: la calculadora no despidió a los contadores, les quitó la parte aburrida. Automatizar le quita a tu equipo lo repetitivo para que se dedique a atender clientes y vender. Cierre: tu gente vale más que copiar y pegar.'),
    (6, 'Vende tu servicio', 'Por qué tu chatbot responde como un robot', '¿Pusiste un chatbot en tu negocio y responde puras tonterías?', 'Ejemplo: contratar a un vendedor y no decirle qué vendes, a qué precio ni cómo hablarle a tus clientes. La IA es igual: sin la información de tu negocio, inventa. Cierre: un buen chatbot se arma con tus datos, tu tono y tus reglas.'),
    (7, 'Vende tu servicio', 'Qué pasa si el que te hizo el sistema desaparece', 'El programador que te hizo el sistema ya no contesta. ¿Y ahora?', 'Ejemplo: un carro con piezas que nadie más vende. Si nadie entiende cómo está hecho tu sistema, cualquier cambio es un dolor de cabeza. Cierre: pide siempre el sistema documentado y ordenado (así trabajo yo).'),
    (8, 'Vende tu servicio', 'No necesitas una app, necesitas que algo funcione', 'Te voy a ahorrar dinero: probablemente no necesitas una app.', 'Ejemplo: comprar un camión para ir a la panadería. Muchas veces basta con automatizar tu WhatsApp y conectar una hoja de cálculo. Cierre honesto: primero se entiende el problema, después se decide qué construir.'),
    (9, 'Vende tu servicio', '3 señales de que tu negocio necesita automatizar', 'Si te pasa alguna de estas tres cosas, tu negocio necesita automatizar.', '1) Respondes la misma pregunta 20 veces al día. 2) Se te pierden pedidos entre chats. 3) No sabes cuánto vendiste ayer sin ponerte a sumar. Ejemplo: un restaurante que toma pedidos por WhatsApp a mano. Cierre: comenta cuál te pasa.'),
    (10, 'Vende tu servicio', 'Por qué tu página web no te trae clientes', 'Tienes página web y nadie te escribe. Te digo por qué.', 'Ejemplo: un local bonito en una calle sin salida. Si tu web tarda en cargar, no aparece en Google o no tiene un botón claro de WhatsApp, nadie llega a la puerta. Cierre: una web es un vendedor, no un adorno.'),
    (11, 'Vende tu servicio', 'Cuando tus programas no se hablan entre sí', '¿Pasas datos a mano de un programa a otro? Eso tiene solución.', 'Ejemplo: dos empleados que no se hablan y tú haciendo de mensajero todo el día. Una integración hace que tu tienda, tu facturación y tu inventario se pasen la información solos. Cierre: deja de ser el mensajero.'),
    (12, 'IA sin humo', '¿La IA es una burbuja?', '¿La inteligencia artificial es una burbuja que va a explotar? Mi respuesta honesta.', 'Ejemplo: la burbuja del internet en el año 2000. Muchísimas empresas quebraron, pero internet se quedó y cambió todo. Con la IA puede pasar igual: el humo se va, las herramientas útiles se quedan. Cierre: aprende a usar lo que sí sirve.'),
    (13, 'IA sin humo', 'La IA nos está volviendo más brutos', 'La IA nos está volviendo más brutos. Y no es exageración.', 'Ejemplo: el GPS. Antes te sabías las calles; hoy sin Waze no llegas ni a la esquina. El cerebro es un músculo: lo que no usas, se debilita. Cierre con la solución: piensa primero tu respuesta y después compárala con la IA.'),
    (14, 'IA sin humo', '¿La IA te va a quitar el trabajo?', 'No te va a reemplazar la IA. Te va a reemplazar alguien que sepa usarla.', 'Ejemplo: cuando llegó Excel, no despidieron a los que hacían cuentas; ganaron los que aprendieron Excel. Con la IA pasa lo mismo. Cierre: la pregunta no es si llega, es si vas a saber usarla.'),
    (15, 'IA sin humo', 'La IA se equivoca, y con mucha seguridad', 'La IA te puede mentir en la cara, y con una seguridad impresionante.', 'Ejemplo: ese amigo que no sabe la respuesta pero te contesta como si fuera experto. A eso se le llama alucinación. Cierre: úsala, pero revisa los datos importantes (precios, leyes, salud).'),
    (16, 'IA sin humo', 'No le pegues todo a ChatGPT', 'Para de pegarle a ChatGPT los datos de tus clientes.', 'Ejemplo: contarle tus secretos a un desconocido en el metro. Contraseñas, datos de clientes o contratos no deberían ir a cualquier herramienta. Cierre: hay formas de usar IA cuidando tu información; pregunta antes de pegar.'),
    (17, 'IA sin humo', 'El negocio de los gurús de la IA', 'Si alguien te promete 10.000 dólares al mes con IA sin hacer nada, el negocio es venderte el curso.', 'Ejemplo: en la fiebre del oro, los que más ganaron fueron los que vendían palas. Desconfía de lo fácil y rápido. Cierre: la IA ahorra tiempo, pero no hace el trabajo por ti.'),
    (18, 'IA sin humo', '¿Está bien usar IA para estudiar?', 'Estudio ingeniería y uso IA todos los días. Así la uso sin hacer trampa.', 'Ejemplo: usar calculadora sin saber sumar vs. usarla cuando ya sabes. Úsala como un profesor que te explica, no como el compañero que te hace la tarea. Cierre: pídele que te explique, no que te resuelva.'),
    (19, 'IA sin humo', 'La IA no tiene ideas, tiene promedios', '¿Por qué todo el contenido hecho con IA se ve igual?', 'Ejemplo: si mezclas las recetas de todas las abuelas del mundo, te sale una sopa sin sabor. La IA responde con el promedio de lo que ya existe. Cierre: tu experiencia y tu forma de hablar es lo que la IA no puede copiar.'),
    (20, 'IA sin humo', 'La IA es un pasante muy rápido', 'Trabajo con IA todo el día. Esto es lo que nadie te cuenta.', 'Ejemplo: tener un pasante rapidísimo que nunca se cansa, pero que hay que revisarle todo. Te ahorra horas, pero si no lo supervisas, la embarra. Cierre: la IA no te quita el trabajo de pensar; te cambia el trabajo.'),
    (21, 'IA explicada fácil', '¿Qué es un agente de IA?', 'Todo el mundo habla de agentes de IA. Te lo explico en 30 segundos.', 'Ejemplo: ChatGPT es un consultor que te dice qué hacer. Un agente es un asistente que lo hace por ti: busca la información, manda el correo, agenda la cita. Cierre: lo usan negocios para atender clientes sin estar pegados al teléfono.'),
    (22, 'IA explicada fácil', '¿Qué es una API?', '¿Qué es una API? Te lo explico con un restaurante.', 'Ejemplo: tú no entras a la cocina. Le pides al mesonero, él va a la cocina y te trae el plato. La API es ese mesonero entre dos programas. Cierre: así tu tienda online habla con el banco o con tu sistema de facturas.'),
    (23, 'IA explicada fácil', '¿Qué es automatizar con n8n?', 'Así funciona una automatización, explicado con fichas de dominó.', 'Ejemplo: empujas la primera ficha y caen todas solas. Llega un pedido → se guarda → te avisa por Telegram → le responde al cliente. Eso es un flujo en n8n. Cierre: tú solo empujas la primera ficha (o ni eso).'),
    (24, 'IA explicada fácil', '¿Qué es un token y por qué la IA te cobra por eso?', '¿Por qué la IA cobra por ''tokens''? Te lo explico con un taxi.', 'Ejemplo: el taxímetro cobra por kilómetro; la IA cobra por pedacitos de palabra. Mientras más largo lo que le mandas y lo que responde, más paga. Cierre: por eso cada modelo tiene su precio (link al video de qué modelo de Claude usar).'),
    (25, 'IA explicada fácil', '¿Qué es una base de datos?', '¿Qué es una base de datos? Más simple de lo que crees.', 'Ejemplo: un archivador con carpetas etiquetadas vs. una caja donde tiras todos los papeles. Las dos guardan cosas, pero en una encuentras el papel en un segundo. Cierre: tu negocio necesita el archivador, no la caja.'),
    (26, 'IA explicada fácil', '¿Por qué la IA olvida lo que le dijiste?', '¿Por qué la IA se olvida de lo que le dijiste hace rato?', 'Ejemplo: la IA escribe en una pizarra; cuando se llena, borra lo primero para seguir escribiendo. A eso se le llama ventana de contexto. Cierre: por eso conviene darle un documento con tu contexto en vez de repetirle todo (así trabajo yo).'),
    (27, 'IA explicada fácil', '¿Qué IA usar para cada cosa?', 'ChatGPT, Claude o Gemini: ¿cuál usar para qué?', 'Ejemplo: una caja de herramientas; no usas el martillo para todo. Una para escribir, otra para programar, otra para buscar. Mismo formato que el video de los modelos de Claude. Antes de grabar: verificar los datos actuales de cada herramienta, no inventar.'),
    (28, 'IA explicada fácil', '¿Qué es la nube?', 'Tus fotos no están en el cielo. Te explico qué es la nube.', 'Ejemplo: guardar en la nube es guardar en la computadora de otra persona (Google, Amazon, Microsoft) que está prendida todo el día. Por eso la ves desde cualquier lado. Cierre: y por eso importa a quién le confías tus datos.'),
    (29, 'IA explicada fácil', 'Cómo pedirle algo a la IA para que te entienda', 'Si la IA te responde mal, el problema puede ser cómo le preguntas.', 'Ejemplo: al taxista no le dices ''llévame a un sitio bonito'', le das la dirección. A la IA dile qué quieres, para quién, con qué tono y dale un ejemplo. Cierre: comenta PROMPT y te paso mi plantilla.')
),
resolved as (
  select i.*, o.user_id, c.id as category_id
  from ideas i
  cross join owner o
  left join lateral (
    select id from content_categories c
    where c.user_id = o.user_id and lower(c.name) = lower(i.category)
    order by c.sort_order
    limit 1
  ) c on true
  where not exists (
    select 1 from content_ideas e
    where e.user_id = o.user_id and lower(e.title) = lower(i.title)
  )
)
insert into content_ideas (user_id, title, hook, description, script, format, category_id, sort_order)
select r.user_id, r.title, r.hook, r.description, '', 'reel', r.category_id,
  (select count(*) from content_ideas e where e.user_id = r.user_id and e.category_id = r.category_id) + r.n
from resolved r;

-- 3. Guía de estilo en el Contexto IA
insert into knowledge_folders (user_id, name, color, sort_order, section)
select p.user_id, 'Marca y voz', '#8b5cf6', 0, 'content'
from app_profiles p
where p.role = 'admin' and p.active
  and not exists (
    select 1 from knowledge_folders f
    where f.user_id = p.user_id and f.section = 'content' and f.name = 'Marca y voz'
  )
order by p.created_at
limit 1;

with owner as (
  select user_id from app_profiles
  where role = 'admin' and active
  order by created_at
  limit 1
),
folder as (
  select f.id, f.user_id from knowledge_folders f
  join owner o on o.user_id = f.user_id
  where f.section = 'content' and f.name = 'Marca y voz'
  limit 1
),
body as (
  select $sty$# Estilo de videos cortos — tono humano

Cómo tienen que sonar los videos de AG. Referencia: el video "¿Qué modelo de Claude deberías usar?" (35 s, personaje animado). Le gustó porque **suena a una persona explicándole algo a un amigo, no a un robot leyendo un guion.**

## La regla de oro

Cualquier persona que no sepa nada de IA tiene que entenderlo a la primera. Si una abuela o el dueño de una panadería no lo entiende, se reescribe.

## Estructura (30–40 s, ~80–100 palabras)

1. **Gancho en forma de pregunta o frase que pica** (≤ 3 s). Ej.: "¿Qué modelo de Claude deberías usar según lo que vayas a hacer?"
2. **Una idea por escena**, una o dos frases cada una. Nada de párrafos.
3. **Cada idea con su "pero"**: ventaja + "eso sí, …" con la desventaja. Eso lo hace creíble.
4. **Un ejemplo de la vida real** para todo lo técnico (ver tabla abajo).
5. **Cierre**: remate corto + por qué te conviene alguien que sabe (cuando el video vende) + recuadro AG "SÍGUEME →".

## Cómo suena (sí)

- Frases cortas, como se habla: "es tu mejor amigo para…", "no hace falta mucha descripción", "eso sí, no es el más…", "el que menos gasta".
- Tuteo, cercano, con un toque de humor.
- Opiniones claras: "para esto, usa esto". Nada de "depende" sin explicar de qué depende.
- Números y comparaciones concretas: "una hora al día son 22 horas al mes".
- Honesto: si algo tiene un límite, se dice.

## Cómo NO suena

- Nada de "en el mundo actual", "descubre cómo", "revoluciona tu negocio", "soluciones innovadoras", "potencia tu…".
- Nada de jerga sin traducir: si aparece "API", "token", "escalable", "agente", va con su ejemplo de la vida real en la misma frase.
- Nada de listas leídas de corrido ni de sonar a anuncio.
- No inventar cifras (seguidores, estudios, porcentajes). Si es una estimación, se dice que lo es.

## Traductor técnico → vida real

| Concepto | Cómo explicarlo |
|---|---|
| Sistema escalable | Un edificio con buenas bases: le puedes poner más pisos sin que se caiga. |
| Vibecoding sin saber | Construir una casa sin planos: se ve bien hasta que le pones el segundo piso. |
| API | El mesonero: tú no entras a la cocina, le pides a él y te trae el plato. |
| Integración | Dos empleados que por fin se hablan, en vez de que tú hagas de mensajero. |
| Automatización (n8n) | Fichas de dominó: llega un pedido y todo lo demás cae solo. |
| Agente de IA | ChatGPT es un consultor que te dice qué hacer; un agente es un asistente que lo hace. |
| Base de datos | Un archivador con carpetas etiquetadas, no una caja donde tiras todo. |
| Token | El taxímetro: la IA te cobra por pedacitos de palabra, como el taxi por kilómetro. |
| Ventana de contexto | Una pizarra: cuando se llena, borra lo primero que escribiste. |
| Alucinación | Ese amigo que no sabe la respuesta pero te contesta con total seguridad. |
| Seguridad | Una casa bonita con la llave debajo del tapete. |
| La nube | Tus fotos no están en el cielo: están en la computadora de otra persona. |
| Prompt | Al taxista no le dices "llévame a un sitio bonito", le das la dirección. |
| Deuda técnica | Arreglar el tubo con teipe: aguanta hoy, explota mañana. |

## Vender sin sonar a vendedor

- El video enseña algo útil primero; la venta es la conclusión lógica, no un anuncio.
- Fórmula de cierre: **problema → ejemplo de la vida real → "por eso, si tu negocio depende de esto, mejor alguien que sepa"**.
- Una sola llamada a la acción por video (seguir, comentar una palabra o escribir por DM).

## Ejemplo de referencia (transcripción del video que le gustó)

> ¿Qué modelo de Claude deberías usar según lo que vayas a hacer?
> Opus 5.5 es tu mejor amigo para código complejo y tareas de conocimiento profundo.
> Sonnet 5.5, para trabajo simple pero bastante preciso: balancea capacidad y velocidad en todas tus tareas diarias. Gasta menos recursos que Opus, pero es menos preciso.
> Fable 5.2: no hace falta mucha descripción, es uno de los más potentes del mercado. Se destaca por su gran capacidad de análisis a profundidad; es el que más recursos gasta.
> Haiku 5.5, el más rápido y barato para construir. Eso sí, no es el más preciso para tareas complejas; es el que menos tokens gasta.

Fíjate: pregunta de gancho, una idea por modelo, cada una con su ventaja y su "pero", palabras simples.
$sty$::text as content
),
upd as (
  update knowledge_docs d
  set content = (select content from body), updated_at = now()
  from owner o
  where d.user_id = o.user_id and d.section = 'content' and d.title = 'Estilo de videos cortos'
  returning d.id
)
insert into knowledge_docs (user_id, folder_id, title, content, sort_order, section)
select f.user_id, f.id, 'Estilo de videos cortos', (select content from body), 1, 'content'
from folder f
where not exists (select 1 from upd);


-- ============================================================
-- BLOQUE 23 — CONTENT: "NO PUBLICAR" COMO DATO (B3)
--
-- Las ideas marcadas no aparecen en el banco ni en "Ready to post", no se
-- pueden programar y la IA nunca las sugiere (get_content_week las omite y
-- plan_content_week las rechaza). Marca las 5 ideas que revelan el stack,
-- las herramientas o el proceso con clientes. Se puede volver a correr.
-- ============================================================

alter table content_ideas
  add column if not exists do_not_publish boolean not null default false;

update content_ideas i
set do_not_publish = true, scheduled_date = null, updated_at = now()
from app_profiles p
where p.role = 'admin' and p.active and i.user_id = p.user_id
  and i.title in (
    'Cómo uso Claude Code para programar más rápido',
    'De la idea al lanzamiento: así entrego un proyecto a un cliente',
    'Creé una app en un fin de semana solo con IA',
    'Herramientas de IA que uso cada semana (y cuánto pago)',
    'Mi stack para crear apps en 2026'
  );


-- ============================================================
-- BLOQUE 24 — CONTENT: FORMATO Y ESTILO SEPARADOS (B2)
--
-- format = dónde se publica (reel, carrusel, post, historia, video = video
-- largo, texto = blog). Se mantienen las claves de siempre porque las usan
-- las filas actuales y el servidor MCP.
-- style  = cómo se produce: animado | humano | noticia | foto ('' = sin definir).
-- Rellena el estilo de lo que se puede deducir; lo ambiguo queda en '' para
-- que Andrés lo defina (filtro "No style" en el Idea board). Se puede volver
-- a correr: solo toca filas con style = ''.
-- ============================================================

alter table content_ideas
  add column if not exists style text not null default '';

alter table content_ideas drop constraint if exists content_ideas_style_check;
alter table content_ideas add constraint content_ideas_style_check
  check (style in ('', 'animado', 'humano', 'noticia', 'foto'));

alter table content_ideas drop constraint if exists content_ideas_format_check;
alter table content_ideas add constraint content_ideas_format_check
  check (format in ('', 'reel', 'carrusel', 'post', 'historia', 'video', 'texto'));

-- Noticias (incluye la serie de los domingos y el recap del año)
update content_ideas set style = 'noticia'
where style = '' and (
  title like 'Noticias de la semana%'
  or title in (
    'Renuncia el CEO de NVIDIA: la carta, la presunta espía y la caída en bolsa',
    'La empresa de Claude sale a bolsa: los números',
    'Las supuestas prohibiciones de Claude del 12 de noviembre',
    'Lo más importante que pasó en IA en 2026'
  )
);

-- Andrés a cámara / material real
update content_ideas set style = 'humano'
where style = '' and title in (
  'Inauguración del Caracas Culinary Campus',
  'Automaticé mi planificación de contenido con IA',
  'Mi setup de trabajo (escritorio, micrófonos y apps)',
  'Cómo conseguir clientes sin tener portafolio',
  'Le enseño a mi familia a usar IA'
);

-- Videos animados: los terminados de videos/out y los pendientes con
-- "Estilo: …" en la descripción. "Programador en Venezuela…" queda sin
-- definir: el plan dice reel humano y PENDIENTES.md dice animado.
update content_ideas set style = 'animado'
where style = ''
  and title <> 'Programador en Venezuela vs. trabajando para afuera'
  and (
    description like '%Estilo:%'
    or title in (
      'Cómo empezar a usar la IA si no sabes hacerlo',
      'El error más común al usar IA para trabajar',
      'Nunca le escribas esto a la IA',
      'Tres errores al pedirle algo a la IA',
      '3 prompts que uso todos los días',
      'La IA no piensa: adivina (cómo funciona por dentro)',
      '¿La IA me va a reemplazar? La verdad',
      'La carrera de la IA en dinero',
      '¿Internet lo inventaron los militares? La historia real',
      'El primer mensaje de internet fue un error',
      'Trabajar para afuera desde Caracas',
      'YouTube nació como una página de citas'
    )
  );

-- Carruseles y posts son piezas de imagen
update content_ideas set style = 'foto'
where style = '' and format in ('carrusel', 'post');


-- ============================================================
-- BLOQUE 25 — CONTENT: PUBLICACIONES (B1)
--
-- Una fila por pieza y plataforma donde se publicó: dónde, cuándo y el
-- link. Una pieza cuenta como "publicada" si tiene al menos una fila. Las
-- métricas NO van acá: son fotos fechadas en content_post_metrics
-- (BLOQUE 27), para ver cómo crece cada publicación.
-- ============================================================

create table if not exists content_publications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  idea_id uuid not null references content_ideas(id) on delete cascade,
  platform text not null check (platform in ('instagram', 'tiktok', 'linkedin', 'youtube', 'otro')),
  published_at timestamptz not null default now(),
  url text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists content_publications_idea_idx
  on content_publications (user_id, idea_id);

alter table content_publications enable row level security;

drop policy if exists "nexus read" on content_publications;
drop policy if exists "nexus insert" on content_publications;
drop policy if exists "nexus update" on content_publications;
drop policy if exists "nexus delete" on content_publications;
create policy "nexus read" on content_publications for select
  using (user_id = auth.uid() or public.nexus_can_view('content'));
create policy "nexus insert" on content_publications for insert
  with check (user_id = auth.uid() and (public.nexus_is_admin() or public.nexus_can_edit('content')));
create policy "nexus update" on content_publications for update
  using (user_id = auth.uid() or public.nexus_can_edit('content'));
create policy "nexus delete" on content_publications for delete
  using (user_id = auth.uid());


-- ============================================================
-- BLOQUE 26 — MÓDULO PIPELINE: SEGUIMIENTO DE CLIENTES ("el guardián")
--
-- Etapas con una regla (máximo de días sin movimiento) y una plantilla de
-- mensaje de seguimiento; oportunidades (clientes / leads) que pasan por las
-- etapas; y un historial de lo que pasó con cada una, hecho por Andrés o por
-- un agente (pipeline_review / pipeline_update por MCP). El guardián marca lo
-- que se pasó de la regla y propone el mensaje; nunca envía nada solo.
-- Crea las 4 etapas por defecto si la cuenta admin no tiene ninguna.
-- ============================================================

create table if not exists pipeline_stages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default '',
  max_days integer not null default 3 check (max_days >= 0),
  rule text not null default '',
  message_template text not null default '',
  color text not null default '#8b5cf6',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists pipeline_deals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default '',
  company text not null default '',
  contact text not null default '',
  channel text not null default 'whatsapp',
  stage_id uuid references pipeline_stages(id) on delete set null,
  note text not null default '',
  value numeric,
  currency text not null default 'USD',
  status text not null default 'open' check (status in ('open', 'won', 'lost')),
  last_activity_at timestamptz not null default now(),
  suggested_message text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists pipeline_deals_stage_idx on pipeline_deals (user_id, stage_id, sort_order);

-- Origen del lead: de qué red y de qué pieza de contenido salió. Las
-- estadísticas de Content cuentan como "lead" todo deal con origen en
-- contenido (tiktok / instagram) o con pieza asociada.
alter table pipeline_deals
  add column if not exists source text not null default '',
  add column if not exists source_idea_id uuid references content_ideas(id) on delete set null;

create index if not exists pipeline_deals_source_idea_idx on pipeline_deals (source_idea_id);

create table if not exists pipeline_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  deal_id uuid not null references pipeline_deals(id) on delete cascade,
  kind text not null default 'note',
  body text not null default '',
  actor text not null default 'andres' check (actor in ('andres', 'agent')),
  created_at timestamptz not null default now()
);

create index if not exists pipeline_activity_deal_idx on pipeline_activity (deal_id, created_at desc);

alter table pipeline_stages enable row level security;
alter table pipeline_deals enable row level security;
alter table pipeline_activity enable row level security;

drop policy if exists "nexus read" on pipeline_stages;
drop policy if exists "nexus insert" on pipeline_stages;
drop policy if exists "nexus update" on pipeline_stages;
drop policy if exists "nexus delete" on pipeline_stages;
create policy "nexus read" on pipeline_stages for select
  using (user_id = auth.uid() or public.nexus_can_view('pipeline'));
create policy "nexus insert" on pipeline_stages for insert
  with check (user_id = auth.uid() and (public.nexus_is_admin() or public.nexus_can_edit('pipeline')));
create policy "nexus update" on pipeline_stages for update
  using (user_id = auth.uid() or public.nexus_can_edit('pipeline'));
create policy "nexus delete" on pipeline_stages for delete
  using (user_id = auth.uid());

drop policy if exists "nexus read" on pipeline_deals;
drop policy if exists "nexus insert" on pipeline_deals;
drop policy if exists "nexus update" on pipeline_deals;
drop policy if exists "nexus delete" on pipeline_deals;
create policy "nexus read" on pipeline_deals for select
  using (user_id = auth.uid() or public.nexus_can_view('pipeline'));
create policy "nexus insert" on pipeline_deals for insert
  with check (user_id = auth.uid() and (public.nexus_is_admin() or public.nexus_can_edit('pipeline')));
create policy "nexus update" on pipeline_deals for update
  using (user_id = auth.uid() or public.nexus_can_edit('pipeline'));
create policy "nexus delete" on pipeline_deals for delete
  using (user_id = auth.uid());

drop policy if exists "nexus read" on pipeline_activity;
drop policy if exists "nexus insert" on pipeline_activity;
drop policy if exists "nexus update" on pipeline_activity;
drop policy if exists "nexus delete" on pipeline_activity;
create policy "nexus read" on pipeline_activity for select
  using (user_id = auth.uid() or public.nexus_can_view('pipeline'));
create policy "nexus insert" on pipeline_activity for insert
  with check (user_id = auth.uid() and (public.nexus_is_admin() or public.nexus_can_edit('pipeline')));
create policy "nexus update" on pipeline_activity for update
  using (user_id = auth.uid() or public.nexus_can_edit('pipeline'));
create policy "nexus delete" on pipeline_activity for delete
  using (user_id = auth.uid());

-- Etapas por defecto (las de la referencia), solo si no hay ninguna
with owner as (
  select user_id from app_profiles where role = 'admin' and active order by created_at limit 1
),
s(name, max_days, rule, message_template, color, sort_order) as (values
  ('Contacto', 2, 'Más de 2 días sin respuesta',
   'Hola {nombre}, ¿pudiste ver la información que te envié? Cuéntame si te quedó alguna duda.', '#06b6d4', 0),
  ('Conversación', 3, 'Más de 3 días sin identificar qué necesita',
   'Hola {nombre}, me quedé pensando en lo que me contaste. ¿Te parece si agendamos 15 minutos para ver cómo resolverlo?', '#8b5cf6', 1),
  ('Propuesta', 3, 'Más de 3 días sin respuesta a la propuesta',
   'Hola {nombre}, ¿pudiste revisar la propuesta? ¿Qué necesitas para avanzar?', '#f59e0b', 2),
  ('Cierre', 2, 'Duda sin resolver por más de 2 días',
   'Hola {nombre}, ¿quedó alguna duda pendiente para arrancar? Te ayudo a resolverla hoy.', '#10b981', 3)
)
insert into pipeline_stages (user_id, name, max_days, rule, message_template, color, sort_order)
select o.user_id, s.name, s.max_days, s.rule, s.message_template, s.color, s.sort_order
from s cross join owner o
where not exists (select 1 from pipeline_stages p where p.user_id = o.user_id);


-- ============================================================
-- BLOQUE 27 — CONTENT: ESTADÍSTICAS (cuenta por día, fotos por publicación,
-- horarios activos)
--
-- Requiere los BLOQUES 25 y 26. Toda métrica es nullable: null = "sin datos",
-- nunca 0. Cargar dos veces el mismo día / la misma foto actualiza, no
-- duplica. source = de dónde salió el dato (manual, mcp desde una captura,
-- o api cuando exista la sincronización de la Fase 2).
-- ============================================================

-- a) Métricas de la cuenta por día y plataforma
create table if not exists content_account_daily (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('tiktok', 'instagram')),
  day date not null,
  views integer,
  unique_viewers integer,
  new_viewers integer,
  profile_views integer,
  followers_gained integer,   -- neto del día (puede ser negativo)
  followers_total integer,
  likes integer,
  comments integer,
  shares integer,
  saves integer,
  source text not null default 'manual' check (source in ('manual', 'mcp', 'api')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, platform, day)
);

-- b) Fotos fechadas de cada publicación (la más reciente = cómo va hoy)
create table if not exists content_post_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  publication_id uuid not null references content_publications(id) on delete cascade,
  captured_on date not null default current_date,
  views integer,
  likes integer,
  comments integer,
  shares integer,
  saves integer,
  avg_watch_seconds numeric,
  full_watch_pct numeric check (full_watch_pct is null or (full_watch_pct >= 0 and full_watch_pct <= 100)),
  profile_views integer,      -- visitas al perfil que trajo esta pieza (Instagram lo da por post)
  follows integer,            -- seguidores que trajo esta pieza
  source text not null default 'manual' check (source in ('manual', 'mcp', 'api')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (publication_id, captured_on)
);

create index if not exists content_post_metrics_pub_idx
  on content_post_metrics (user_id, publication_id, captured_on desc);

-- c) Horarios activos ("Most active times"): 0 = lunes … 6 = domingo, hora
-- en horario de Caracas. Cada carga reemplaza el valor de esa celda.
create table if not exists content_active_times (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('tiktok', 'instagram')),
  weekday smallint not null check (weekday between 0 and 6),
  hour smallint not null check (hour between 0 and 23),
  value numeric not null,
  captured_on date not null default current_date,
  source text not null default 'manual' check (source in ('manual', 'mcp', 'api')),
  created_at timestamptz not null default now(),
  unique (user_id, platform, weekday, hour)
);

alter table content_account_daily enable row level security;
alter table content_post_metrics enable row level security;
alter table content_active_times enable row level security;

drop policy if exists "nexus read" on content_account_daily;
drop policy if exists "nexus insert" on content_account_daily;
drop policy if exists "nexus update" on content_account_daily;
drop policy if exists "nexus delete" on content_account_daily;
create policy "nexus read" on content_account_daily for select
  using (user_id = auth.uid() or public.nexus_can_view('content'));
create policy "nexus insert" on content_account_daily for insert
  with check (user_id = auth.uid() and (public.nexus_is_admin() or public.nexus_can_edit('content')));
create policy "nexus update" on content_account_daily for update
  using (user_id = auth.uid() or public.nexus_can_edit('content'));
create policy "nexus delete" on content_account_daily for delete
  using (user_id = auth.uid());

drop policy if exists "nexus read" on content_post_metrics;
drop policy if exists "nexus insert" on content_post_metrics;
drop policy if exists "nexus update" on content_post_metrics;
drop policy if exists "nexus delete" on content_post_metrics;
create policy "nexus read" on content_post_metrics for select
  using (user_id = auth.uid() or public.nexus_can_view('content'));
create policy "nexus insert" on content_post_metrics for insert
  with check (user_id = auth.uid() and (public.nexus_is_admin() or public.nexus_can_edit('content')));
create policy "nexus update" on content_post_metrics for update
  using (user_id = auth.uid() or public.nexus_can_edit('content'));
create policy "nexus delete" on content_post_metrics for delete
  using (user_id = auth.uid());

drop policy if exists "nexus read" on content_active_times;
drop policy if exists "nexus insert" on content_active_times;
drop policy if exists "nexus update" on content_active_times;
drop policy if exists "nexus delete" on content_active_times;
create policy "nexus read" on content_active_times for select
  using (user_id = auth.uid() or public.nexus_can_view('content'));
create policy "nexus insert" on content_active_times for insert
  with check (user_id = auth.uid() and (public.nexus_is_admin() or public.nexus_can_edit('content')));
create policy "nexus update" on content_active_times for update
  using (user_id = auth.uid() or public.nexus_can_edit('content'));
create policy "nexus delete" on content_active_times for delete
  using (user_id = auth.uid());


-- ============================================================
-- BLOQUE 28 — CONTENT: TOTALES DE UN PERIODO
--
-- TikTok e Instagram casi siempre muestran totales de 7 / 28 / 30 días
-- ("del 7 al 13 nov: 5.200 vistas"), no datos por día. Esta tabla guarda ese
-- total tal cual, con su rango, sin repartirlo en días inventados. Stats y
-- get_analytics_summary lo usan cuando el periodo no tiene datos diarios, y
-- siempre dicen que es un total y no una suma de días.
-- Solo crea una tabla nueva: no toca datos existentes. Se puede volver a correr.
-- ============================================================

create table if not exists content_period_totals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('tiktok', 'instagram')),
  from_day date not null,
  to_day date not null,
  views integer,
  unique_viewers integer,
  new_viewers integer,
  profile_views integer,
  followers_gained integer,
  followers_total integer,
  likes integer,
  comments integer,
  shares integer,
  saves integer,
  source text not null default 'manual' check (source in ('manual', 'mcp', 'api')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (to_day >= from_day),
  unique (user_id, platform, from_day, to_day)
);

alter table content_period_totals enable row level security;

drop policy if exists "nexus read" on content_period_totals;
drop policy if exists "nexus insert" on content_period_totals;
drop policy if exists "nexus update" on content_period_totals;
drop policy if exists "nexus delete" on content_period_totals;
create policy "nexus read" on content_period_totals for select
  using (user_id = auth.uid() or public.nexus_can_view('content'));
create policy "nexus insert" on content_period_totals for insert
  with check (user_id = auth.uid() and (public.nexus_is_admin() or public.nexus_can_edit('content')));
create policy "nexus update" on content_period_totals for update
  using (user_id = auth.uid() or public.nexus_can_edit('content'));
create policy "nexus delete" on content_period_totals for delete
  using (user_id = auth.uid());


-- ============================================================
-- BLOQUE 29 — BRAIN SE PUEDE COMPARTIR DESDE EL PANEL ADMIN
--
-- knowledge_folders / knowledge_docs guardan BRAIN (section 'brain') y el
-- AI context de Content (section 'content'). Antes los cubría el permiso
-- del módulo 'knowledge', que ya no existe. Ahora:
--   · 'brain'   → quien tenga Ver / Editar en BRAIN (panel Admin)
--   · 'content' → quien tenga Ver / Editar en Content
-- Borrar sigue siendo solo del dueño. Solo cambia políticas: no toca datos.
-- Se puede volver a correr.
-- ============================================================

drop policy if exists "nexus read" on knowledge_folders;
drop policy if exists "nexus insert" on knowledge_folders;
drop policy if exists "nexus update" on knowledge_folders;
drop policy if exists "nexus delete" on knowledge_folders;
create policy "nexus read" on knowledge_folders for select
  using (
    user_id = auth.uid()
    or (section = 'brain' and public.nexus_can_view('brain'))
    or (section = 'content' and public.nexus_can_view('content'))
  );
create policy "nexus insert" on knowledge_folders for insert
  with check (
    user_id = auth.uid() and (
      public.nexus_is_admin()
      or (section = 'brain' and public.nexus_can_edit('brain'))
      or (section = 'content' and public.nexus_can_edit('content'))
    )
  );
create policy "nexus update" on knowledge_folders for update
  using (
    user_id = auth.uid()
    or (section = 'brain' and public.nexus_can_edit('brain'))
    or (section = 'content' and public.nexus_can_edit('content'))
  );
create policy "nexus delete" on knowledge_folders for delete
  using (user_id = auth.uid());

drop policy if exists "nexus read" on knowledge_docs;
drop policy if exists "nexus insert" on knowledge_docs;
drop policy if exists "nexus update" on knowledge_docs;
drop policy if exists "nexus delete" on knowledge_docs;
create policy "nexus read" on knowledge_docs for select
  using (
    user_id = auth.uid()
    or (section = 'brain' and public.nexus_can_view('brain'))
    or (section = 'content' and public.nexus_can_view('content'))
  );
create policy "nexus insert" on knowledge_docs for insert
  with check (
    user_id = auth.uid() and (
      public.nexus_is_admin()
      or (section = 'brain' and public.nexus_can_edit('brain'))
      or (section = 'content' and public.nexus_can_edit('content'))
    )
  );
create policy "nexus update" on knowledge_docs for update
  using (
    user_id = auth.uid()
    or (section = 'brain' and public.nexus_can_edit('brain'))
    or (section = 'content' and public.nexus_can_edit('content'))
  );
create policy "nexus delete" on knowledge_docs for delete
  using (user_id = auth.uid());


-- ============================================================
-- BLOQUE 30 — EL CHAT DEL DASHBOARD PARA OTRAS CUENTAS
--
-- Andrés puede darle "Dashboard (chat)" a otra cuenta en el panel Admin.
-- El worker inicia sesión como Andrés (admin), así que para responderle a
-- esa cuenta necesita leer sus mensajes y conversaciones, escribir la
-- respuesta a su nombre y abrir sus adjuntos. Estas políticas se SUMAN a
-- las que ya existen (cada cuenta sigue viendo solo lo suyo); solo el admin
-- ve todo. El worker además se niega a responder a cuentas sin el permiso.
-- No toca datos. Se puede volver a correr.
-- ============================================================

drop policy if exists "admin worker read" on chat_messages;
drop policy if exists "admin worker insert" on chat_messages;
drop policy if exists "admin worker update" on chat_messages;
create policy "admin worker read" on chat_messages for select using (public.nexus_is_admin());
create policy "admin worker insert" on chat_messages for insert with check (public.nexus_is_admin());
create policy "admin worker update" on chat_messages for update using (public.nexus_is_admin());

drop policy if exists "admin worker read" on chat_conversations;
drop policy if exists "admin worker update" on chat_conversations;
create policy "admin worker read" on chat_conversations for select using (public.nexus_is_admin());
create policy "admin worker update" on chat_conversations for update using (public.nexus_is_admin());

drop policy if exists "chat-files admin read" on storage.objects;
create policy "chat-files admin read" on storage.objects for select
  using (bucket_id = 'chat-files' and public.nexus_is_admin());


-- ============================================================
-- BLOQUE 31 — TAREAS PARA EL ASISTENTE (pestaña "Tareas" del dashboard)
--
-- Andrés le deja tareas al asistente (el chat de NEXUS / Claude por MCP) y
-- lleva el control: estado, prioridad, fecha límite y lo que el asistente
-- reporta al terminar (result). updated_by dice quién tocó la tarea por
-- última vez (andres | agent). El asistente las lee con tasks_list y las
-- actualiza con task_update. Privada por cuenta, como dashboard_*.
-- No toca datos. Se puede volver a correr.
-- ============================================================

create table if not exists assistant_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '',
  details text not null default '',
  status text not null default 'pendiente'
    check (status in ('pendiente', 'en_curso', 'bloqueada', 'hecha')),
  priority text not null default 'media'
    check (priority in ('alta', 'media', 'baja')),
  due_date date,
  result text not null default '',
  updated_by text not null default 'andres' check (updated_by in ('andres', 'agent')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists assistant_tasks_user_idx
  on assistant_tasks (user_id, status, sort_order);

alter table assistant_tasks enable row level security;

drop policy if exists "nexus read" on assistant_tasks;
drop policy if exists "nexus insert" on assistant_tasks;
drop policy if exists "nexus update" on assistant_tasks;
drop policy if exists "nexus delete" on assistant_tasks;
create policy "nexus read" on assistant_tasks for select using (auth.uid() = user_id);
create policy "nexus insert" on assistant_tasks for insert with check (auth.uid() = user_id);
create policy "nexus update" on assistant_tasks for update using (auth.uid() = user_id);
create policy "nexus delete" on assistant_tasks for delete using (auth.uid() = user_id);


-- ============================================================
-- BLOQUE 32 — SUBTAREAS EN LAS TAREAS DEL ASISTENTE
--
-- Agrega la checklist de cada tarea: [{ "id": "...", "text": "...", "done": false }].
-- La descripción sigue en details (ahora se escribe y se muestra en Markdown).
-- No toca datos. Se puede volver a correr.
-- ============================================================

alter table assistant_tasks
  add column if not exists checklist jsonb not null default '[]'::jsonb;



-- ============================================================
-- BLOQUE 33 — CALENDARIO DEL DASHBOARD (pestaña "Calendario")
--
-- Recordatorios, tareas y eventos puestos en cualquier día del mes.
-- event_time es "HH:MM" o '' si es de todo el día. Privada por cuenta,
-- como dashboard_*. No toca datos. Se puede volver a correr.
-- ============================================================

create table if not exists calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '',
  notes text not null default '',
  event_date date not null,
  event_time text not null default '',
  kind text not null default 'recordatorio'
    check (kind in ('recordatorio', 'tarea', 'evento')),
  done boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists calendar_events_user_date_idx
  on calendar_events (user_id, event_date);

alter table calendar_events enable row level security;

drop policy if exists "nexus read" on calendar_events;
drop policy if exists "nexus insert" on calendar_events;
drop policy if exists "nexus update" on calendar_events;
drop policy if exists "nexus delete" on calendar_events;
create policy "nexus read" on calendar_events for select using (auth.uid() = user_id);
create policy "nexus insert" on calendar_events for insert with check (auth.uid() = user_id);
create policy "nexus update" on calendar_events for update using (auth.uid() = user_id);
create policy "nexus delete" on calendar_events for delete using (auth.uid() = user_id);



-- ============================================================
-- BLOQUE 34 — BUZÓN DEL ASISTENTE (pestaña "Buzón" del dashboard)
--
-- assistant_messages: hilo asíncrono entre Andrés y el asistente (como
-- "Mensajes" de los proyectos). author = andres | agent; seen_by_agent_at
-- lo pone buzon_read al leerlo (la UI muestra "Visto").
-- assistant_notes: notas sueltas (Markdown, fijables) que se dejan entre sí.
-- Privadas por cuenta, como dashboard_*. No toca datos. Se puede volver a correr.
-- ============================================================

create table if not exists assistant_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  author text not null default 'andres' check (author in ('andres', 'agent')),
  body text not null default '',
  seen_by_agent_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists assistant_messages_user_idx
  on assistant_messages (user_id, created_at);

create table if not exists assistant_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '',
  body text not null default '',
  pinned boolean not null default false,
  updated_by text not null default 'andres' check (updated_by in ('andres', 'agent')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists assistant_notes_user_idx
  on assistant_notes (user_id, pinned, updated_at);

alter table assistant_messages enable row level security;
alter table assistant_notes enable row level security;

drop policy if exists "nexus read" on assistant_messages;
drop policy if exists "nexus insert" on assistant_messages;
drop policy if exists "nexus update" on assistant_messages;
drop policy if exists "nexus delete" on assistant_messages;
create policy "nexus read" on assistant_messages for select using (auth.uid() = user_id);
create policy "nexus insert" on assistant_messages for insert with check (auth.uid() = user_id);
create policy "nexus update" on assistant_messages for update using (auth.uid() = user_id);
create policy "nexus delete" on assistant_messages for delete using (auth.uid() = user_id);

drop policy if exists "nexus read" on assistant_notes;
drop policy if exists "nexus insert" on assistant_notes;
drop policy if exists "nexus update" on assistant_notes;
drop policy if exists "nexus delete" on assistant_notes;
create policy "nexus read" on assistant_notes for select using (auth.uid() = user_id);
create policy "nexus insert" on assistant_notes for insert with check (auth.uid() = user_id);
create policy "nexus update" on assistant_notes for update using (auth.uid() = user_id);
create policy "nexus delete" on assistant_notes for delete using (auth.uid() = user_id);

-- Respuestas en vivo (si no, la pantalla se actualiza sola cada 8 s)
do $$
begin
  alter publication supabase_realtime add table assistant_messages;
exception when duplicate_object then null;
end $$;


-- ============================================================
-- BLOQUE 35 — AGENCY FINANCE (finanzas de la agencia)
--
-- Módulo independiente de las finanzas personales (/agency-finance).
-- Maneja categorías personalizables, tasas multimoneda (DolarAPI + propias),
-- nómina, costos fijos recurrentes, movimientos (fijos/variables/nómina/ingresos,
-- pagados o pendientes) y presupuesto mensual planificado global y por categoría.
-- Sin bloques DO: en este editor no se ejecutan. Se puede volver a correr.
-- ============================================================

create table if not exists agency_finance_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default '',
  kind text not null default 'expense' check (kind in ('income', 'expense', 'both')),
  default_cost_type text not null default 'variable'
    check (default_cost_type in ('fixed', 'variable', 'payroll', 'other')),
  color text not null default '#8b5cf6',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists agency_finance_categories_user_idx
  on agency_finance_categories (user_id, sort_order);

create table if not exists agency_finance_rates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null,
  label text not null default '',
  currency text not null default 'USD',
  per_usd numeric,
  updated_at timestamptz not null default now(),
  unique (user_id, code)
);

create table if not exists agency_finance_payroll_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default '',
  role text not null default '',
  pay_type text not null default 'salary'
    check (pay_type in ('salary', 'retainer', 'hourly', 'commission')),
  default_amount numeric not null default 0,
  default_rate_code text not null default 'USD_BCV',
  pay_day integer,
  active boolean not null default true,
  notes text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists agency_finance_payroll_members_user_idx
  on agency_finance_payroll_members (user_id, sort_order);

create table if not exists agency_finance_fixed_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default '',
  vendor text not null default '',
  category_id uuid references agency_finance_categories(id) on delete set null,
  default_amount numeric not null default 0,
  default_rate_code text not null default 'USD_BCV',
  due_day integer,
  active boolean not null default true,
  notes text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists agency_finance_fixed_items_user_idx
  on agency_finance_fixed_items (user_id, sort_order);

create table if not exists agency_finance_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'expense' check (kind in ('income', 'expense')),
  cost_type text not null default 'variable'
    check (cost_type in ('fixed', 'variable', 'payroll', 'other')),
  status text not null default 'paid' check (status in ('paid', 'pending')),
  occurred_on date not null,
  description text not null default '',
  counterparty text not null default '',
  category_id uuid references agency_finance_categories(id) on delete set null,
  payroll_member_id uuid references agency_finance_payroll_members(id) on delete set null,
  fixed_item_id uuid references agency_finance_fixed_items(id) on delete set null,
  amount numeric not null default 0,
  currency text not null default 'USD',
  rate_per_usd numeric not null default 1,
  rate_label text not null default 'BCV',
  amount_usd numeric not null default 0,
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists agency_finance_transactions_user_date_idx
  on agency_finance_transactions (user_id, occurred_on desc);

create table if not exists agency_finance_month_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  month text not null,
  planned_income numeric not null default 0,
  planned_expense numeric not null default 0,
  category_budgets jsonb not null default '{}'::jsonb,
  notes text not null default '',
  updated_at timestamptz not null default now(),
  unique (user_id, month)
);

alter table agency_finance_categories enable row level security;
alter table agency_finance_rates enable row level security;
alter table agency_finance_payroll_members enable row level security;
alter table agency_finance_fixed_items enable row level security;
alter table agency_finance_transactions enable row level security;
alter table agency_finance_month_plans enable row level security;

drop policy if exists "nexus read" on agency_finance_categories;
drop policy if exists "nexus insert" on agency_finance_categories;
drop policy if exists "nexus update" on agency_finance_categories;
drop policy if exists "nexus delete" on agency_finance_categories;
create policy "nexus read" on agency_finance_categories for select
  using (user_id = auth.uid() or public.nexus_can_view('agency-finance'));
create policy "nexus insert" on agency_finance_categories for insert
  with check (user_id = auth.uid() and (public.nexus_is_admin() or public.nexus_can_edit('agency-finance')));
create policy "nexus update" on agency_finance_categories for update
  using (user_id = auth.uid() or public.nexus_can_edit('agency-finance'));
create policy "nexus delete" on agency_finance_categories for delete
  using (user_id = auth.uid());

drop policy if exists "nexus read" on agency_finance_rates;
drop policy if exists "nexus insert" on agency_finance_rates;
drop policy if exists "nexus update" on agency_finance_rates;
drop policy if exists "nexus delete" on agency_finance_rates;
create policy "nexus read" on agency_finance_rates for select
  using (user_id = auth.uid() or public.nexus_can_view('agency-finance'));
create policy "nexus insert" on agency_finance_rates for insert
  with check (user_id = auth.uid() and (public.nexus_is_admin() or public.nexus_can_edit('agency-finance')));
create policy "nexus update" on agency_finance_rates for update
  using (user_id = auth.uid() or public.nexus_can_edit('agency-finance'));
create policy "nexus delete" on agency_finance_rates for delete
  using (user_id = auth.uid());

drop policy if exists "nexus read" on agency_finance_payroll_members;
drop policy if exists "nexus insert" on agency_finance_payroll_members;
drop policy if exists "nexus update" on agency_finance_payroll_members;
drop policy if exists "nexus delete" on agency_finance_payroll_members;
create policy "nexus read" on agency_finance_payroll_members for select
  using (user_id = auth.uid() or public.nexus_can_view('agency-finance'));
create policy "nexus insert" on agency_finance_payroll_members for insert
  with check (user_id = auth.uid() and (public.nexus_is_admin() or public.nexus_can_edit('agency-finance')));
create policy "nexus update" on agency_finance_payroll_members for update
  using (user_id = auth.uid() or public.nexus_can_edit('agency-finance'));
create policy "nexus delete" on agency_finance_payroll_members for delete
  using (user_id = auth.uid());

drop policy if exists "nexus read" on agency_finance_fixed_items;
drop policy if exists "nexus insert" on agency_finance_fixed_items;
drop policy if exists "nexus update" on agency_finance_fixed_items;
drop policy if exists "nexus delete" on agency_finance_fixed_items;
create policy "nexus read" on agency_finance_fixed_items for select
  using (user_id = auth.uid() or public.nexus_can_view('agency-finance'));
create policy "nexus insert" on agency_finance_fixed_items for insert
  with check (user_id = auth.uid() and (public.nexus_is_admin() or public.nexus_can_edit('agency-finance')));
create policy "nexus update" on agency_finance_fixed_items for update
  using (user_id = auth.uid() or public.nexus_can_edit('agency-finance'));
create policy "nexus delete" on agency_finance_fixed_items for delete
  using (user_id = auth.uid());

drop policy if exists "nexus read" on agency_finance_transactions;
drop policy if exists "nexus insert" on agency_finance_transactions;
drop policy if exists "nexus update" on agency_finance_transactions;
drop policy if exists "nexus delete" on agency_finance_transactions;
create policy "nexus read" on agency_finance_transactions for select
  using (user_id = auth.uid() or public.nexus_can_view('agency-finance'));
create policy "nexus insert" on agency_finance_transactions for insert
  with check (user_id = auth.uid() and (public.nexus_is_admin() or public.nexus_can_edit('agency-finance')));
create policy "nexus update" on agency_finance_transactions for update
  using (user_id = auth.uid() or public.nexus_can_edit('agency-finance'));
create policy "nexus delete" on agency_finance_transactions for delete
  using (user_id = auth.uid());

drop policy if exists "nexus read" on agency_finance_month_plans;
drop policy if exists "nexus insert" on agency_finance_month_plans;
drop policy if exists "nexus update" on agency_finance_month_plans;
drop policy if exists "nexus delete" on agency_finance_month_plans;
create policy "nexus read" on agency_finance_month_plans for select
  using (user_id = auth.uid() or public.nexus_can_view('agency-finance'));
create policy "nexus insert" on agency_finance_month_plans for insert
  with check (user_id = auth.uid() and (public.nexus_is_admin() or public.nexus_can_edit('agency-finance')));
create policy "nexus update" on agency_finance_month_plans for update
  using (user_id = auth.uid() or public.nexus_can_edit('agency-finance'));
create policy "nexus delete" on agency_finance_month_plans for delete
  using (user_id = auth.uid());


-- ============================================================
-- BLOQUE 36 — PROJECTS CRM (etapas del proyecto, prioridad y tareas fijadas)
--
-- Actualiza el constraint de status en personal_projects (migra 'planning' ->
-- 'onboarding' y otros estados heredados -> 'active') y agrega priority +
-- is_pinned a las tareas del tablero para mostrarlas en Focus.
-- Sin bloques DO: idempotente, conserva los datos existentes.
-- ============================================================

alter table personal_projects
  add column if not exists status text not null default 'active';

alter table personal_projects
  drop constraint if exists personal_projects_status_check;

update personal_projects
  set status = case
    when status = 'planning' then 'onboarding'
    when status in ('onboarding', 'active', 'review', 'paused', 'completed') then status
    else 'active'
  end;

alter table personal_projects
  alter column status set default 'active',
  add constraint personal_projects_status_check
    check (status in ('onboarding', 'active', 'review', 'paused', 'completed'));

alter table project_board_tasks
  add column if not exists priority text not null default 'medium'
    check (priority in ('high', 'medium', 'low')),
  add column if not exists is_pinned boolean not null default false;


-- ============================================================
-- BLOQUE 37 — EVENTOS MENSUALES EN CALENDARIO
--
-- Agrega repeat ('none' | 'monthly') a calendar_events para suscripciones y
-- recordatorios que se repiten el mismo día todos los meses.
-- ============================================================

alter table calendar_events
  add column if not exists repeat text not null default 'none'
    check (repeat in ('none', 'monthly'));


-- ============================================================
-- BLOQUE 38 — REPORTS (reportes por categorías / entornos con texto y PDFs)
--
-- Categorías/entornos personalizables (redes sociales, finanzas, pagos, etc.)
-- y reportes en Markdown/texto + archivos PDF adjuntos en bucket privado.
-- Sin bloques DO: idempotente, se puede volver a correr.
-- ============================================================

create table if not exists report_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default '',
  description text not null default '',
  color text not null default '#8b5cf6',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists report_categories_user_idx
  on report_categories (user_id, sort_order);

create table if not exists report_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid references report_categories(id) on delete set null,
  title text not null default '',
  period_label text not null default '',
  report_date date not null default current_date,
  summary text not null default '',
  content text not null default '',
  files jsonb not null default '[]'::jsonb,
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists report_entries_user_date_idx
  on report_entries (user_id, report_date desc, created_at desc);

alter table report_categories enable row level security;
alter table report_entries enable row level security;

drop policy if exists "nexus read" on report_categories;
drop policy if exists "nexus insert" on report_categories;
drop policy if exists "nexus update" on report_categories;
drop policy if exists "nexus delete" on report_categories;
create policy "nexus read" on report_categories for select
  using (user_id = auth.uid() or public.nexus_can_view('reports'));
create policy "nexus insert" on report_categories for insert
  with check (user_id = auth.uid() and (public.nexus_is_admin() or public.nexus_can_edit('reports')));
create policy "nexus update" on report_categories for update
  using (user_id = auth.uid() or public.nexus_can_edit('reports'));
create policy "nexus delete" on report_categories for delete
  using (user_id = auth.uid());

drop policy if exists "nexus read" on report_entries;
drop policy if exists "nexus insert" on report_entries;
drop policy if exists "nexus update" on report_entries;
drop policy if exists "nexus delete" on report_entries;
create policy "nexus read" on report_entries for select
  using (user_id = auth.uid() or public.nexus_can_view('reports'));
create policy "nexus insert" on report_entries for insert
  with check (user_id = auth.uid() and (public.nexus_is_admin() or public.nexus_can_edit('reports')));
create policy "nexus update" on report_entries for update
  using (user_id = auth.uid() or public.nexus_can_edit('reports'));
create policy "nexus delete" on report_entries for delete
  using (user_id = auth.uid());

-- Bucket privado para PDFs y adjuntos de reportes
insert into storage.buckets (id, name, public)
values ('reports', 'reports', false)
on conflict (id) do update set public = false;

drop policy if exists "reports read" on storage.objects;
drop policy if exists "reports insert" on storage.objects;
drop policy if exists "reports update" on storage.objects;
drop policy if exists "reports delete" on storage.objects;
create policy "reports read" on storage.objects for select
  using (bucket_id = 'reports' and (public.nexus_is_admin() or public.nexus_can_view('reports')));
create policy "reports insert" on storage.objects for insert
  with check (bucket_id = 'reports' and (public.nexus_is_admin() or public.nexus_can_edit('reports')));
create policy "reports update" on storage.objects for update
  using (bucket_id = 'reports' and (public.nexus_is_admin() or public.nexus_can_edit('reports')));
create policy "reports delete" on storage.objects for delete
  using (bucket_id = 'reports' and public.nexus_is_admin());


-- ============================================================
-- BLOQUE 39 — MALLA CURRICULAR: ESTADO "VIENDO" (in_progress)
--
-- Permite guardar el estado 'in_progress' además de 'seen' y 'tentative' en
-- grades_curriculum_progress. Sin bloques DO: idempotente.
-- ============================================================

alter table grades_curriculum_progress
  drop constraint if exists grades_curriculum_progress_status_check;

alter table grades_curriculum_progress
  add constraint grades_curriculum_progress_status_check
    check (status in ('seen', 'in_progress', 'tentative'));

