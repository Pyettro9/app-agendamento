-- GERADO AUTOMATICAMENTE por scripts/gen-categories-sql.mjs — não edite à mão.
-- Pode rodar várias vezes: atualiza nomes/ícones e insere o que faltar.

insert into public.categories (parent_id, name, slug, icon, sort) values (null, 'Saúde', 'saude', '🩺', 0)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'saude'), 'Médicos', 'medicos', '👨‍⚕️', 0)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'medicos'), 'Clínico geral', 'clinico-geral', null, 0)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'medicos'), 'Cardiologista', 'cardiologista', null, 1)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'medicos'), 'Dermatologista', 'dermatologista', null, 2)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'medicos'), 'Endocrinologista', 'endocrinologista', null, 3)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'medicos'), 'Gastroenterologista', 'gastroenterologista', null, 4)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'medicos'), 'Ginecologista', 'ginecologista', null, 5)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'medicos'), 'Neurologista', 'neurologista', null, 6)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'medicos'), 'Oftalmologista', 'oftalmologista', null, 7)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'medicos'), 'Ortopedista', 'ortopedista', null, 8)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'medicos'), 'Otorrinolaringologista', 'otorrinolaringologista', null, 9)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'medicos'), 'Pediatra', 'pediatra', null, 10)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'medicos'), 'Psiquiatra', 'psiquiatra', null, 11)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'medicos'), 'Urologista', 'urologista', null, 12)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'saude'), 'Dentistas', 'dentistas', '🦷', 1)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'saude'), 'Psicólogos', 'psicologos', '🧠', 2)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'saude'), 'Fisioterapeutas', 'fisioterapeutas', '🦴', 3)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'saude'), 'Nutricionistas', 'nutricionistas', '🥗', 4)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'saude'), 'Fonoaudiólogos', 'fonoaudiologos', '🗣️', 5)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'saude'), 'Veterinários', 'veterinarios', '🐾', 6)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values (null, 'Beleza e bem-estar', 'beleza', '💈', 1)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'beleza'), 'Barbearias', 'barbearias', '💈', 0)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'beleza'), 'Salões de beleza', 'saloes', '💇', 1)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'beleza'), 'Manicure e pedicure', 'manicure', '💅', 2)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'beleza'), 'Estética', 'estetica', '✨', 3)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'beleza'), 'Sobrancelhas e cílios', 'sobrancelhas-cilios', '👁️', 4)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'beleza'), 'Massagem', 'massagem', '💆', 5)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'beleza'), 'Tatuagem e piercing', 'tatuagem', '🖋️', 6)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values (null, 'Jurídico', 'juridico', '⚖️', 2)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'juridico'), 'Advogados', 'advogados', '⚖️', 0)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'advogados'), 'Trabalhista', 'advogado-trabalhista', null, 0)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'advogados'), 'Família e sucessões', 'advogado-familia', null, 1)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'advogados'), 'Criminal', 'advogado-criminal', null, 2)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'advogados'), 'Civil', 'advogado-civil', null, 3)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'advogados'), 'Previdenciário (INSS)', 'advogado-previdenciario', null, 4)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'advogados'), 'Tributário', 'advogado-tributario', null, 5)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'advogados'), 'Empresarial', 'advogado-empresarial', null, 6)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'advogados'), 'Direito do consumidor', 'advogado-consumidor', null, 7)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'advogados'), 'Imobiliário', 'advogado-imobiliario', null, 8)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'juridico'), 'Cartórios e despachantes', 'cartorios', '📜', 1)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values (null, 'Consultoria e escritórios', 'consultoria', '💼', 3)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'consultoria'), 'Contabilidade', 'contabilidade', '📊', 0)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'consultoria'), 'Consultoria empresarial', 'consultoria-empresarial', '📈', 1)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'consultoria'), 'Consultoria financeira', 'consultoria-financeira', '💰', 2)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'consultoria'), 'Imobiliárias', 'imobiliarias', '🏠', 3)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'consultoria'), 'Corretoras de seguros', 'seguros', '🛡️', 4)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values (null, 'Aulas e cursos', 'educacao', '📚', 4)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'educacao'), 'Aulas particulares', 'aulas-particulares', '✏️', 0)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'educacao'), 'Idiomas', 'idiomas', '🌎', 1)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'educacao'), 'Música', 'musica', '🎵', 2)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'educacao'), 'Personal trainer', 'personal-trainer', '🏋️', 3)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values (null, 'Outros serviços', 'servicos', '🛠️', 5)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'servicos'), 'Oficinas mecânicas', 'oficinas', '🔧', 0)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'servicos'), 'Lava-jato', 'lava-jato', '🚗', 1)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'servicos'), 'Pet shop e banho e tosa', 'pet-shop', '🐶', 2)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'servicos'), 'Fotógrafos', 'fotografos', '📷', 3)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
insert into public.categories (parent_id, name, slug, icon, sort) values ((select id from public.categories where slug = 'servicos'), 'Assistência técnica', 'assistencia-tecnica', '📱', 4)
  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;
