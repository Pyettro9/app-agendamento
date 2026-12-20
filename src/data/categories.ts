// Fonte única das categorias. O arquivo supabase/migrations/0002_categories.sql
// é gerado a partir daqui com: node scripts/gen-categories-sql.mjs
// Para adicionar uma categoria nova, edite esta lista e gere o SQL de novo.

export type CategorySeed = {
  slug: string;
  name: string;
  icon?: string; // emoji simples, funciona em qualquer plataforma
  children?: CategorySeed[];
};

export const CATEGORY_TREE: CategorySeed[] = [
  {
    slug: 'saude',
    name: 'Saúde',
    icon: '🩺',
    children: [
      {
        slug: 'medicos',
        name: 'Médicos',
        icon: '👨‍⚕️',
        children: [
          { slug: 'clinico-geral', name: 'Clínico geral' },
          { slug: 'cardiologista', name: 'Cardiologista' },
          { slug: 'dermatologista', name: 'Dermatologista' },
          { slug: 'endocrinologista', name: 'Endocrinologista' },
          { slug: 'gastroenterologista', name: 'Gastroenterologista' },
          { slug: 'ginecologista', name: 'Ginecologista' },
          { slug: 'neurologista', name: 'Neurologista' },
          { slug: 'oftalmologista', name: 'Oftalmologista' },
          { slug: 'ortopedista', name: 'Ortopedista' },
          { slug: 'otorrinolaringologista', name: 'Otorrinolaringologista' },
          { slug: 'pediatra', name: 'Pediatra' },
          { slug: 'psiquiatra', name: 'Psiquiatra' },
          { slug: 'urologista', name: 'Urologista' },
        ],
      },
      { slug: 'dentistas', name: 'Dentistas', icon: '🦷' },
      { slug: 'psicologos', name: 'Psicólogos', icon: '🧠' },
      { slug: 'fisioterapeutas', name: 'Fisioterapeutas', icon: '🦴' },
      { slug: 'nutricionistas', name: 'Nutricionistas', icon: '🥗' },
      { slug: 'fonoaudiologos', name: 'Fonoaudiólogos', icon: '🗣️' },
      { slug: 'veterinarios', name: 'Veterinários', icon: '🐾' },
    ],
  },
  {
    slug: 'beleza',
    name: 'Beleza e bem-estar',
    icon: '💈',
    children: [
      { slug: 'barbearias', name: 'Barbearias', icon: '💈' },
      { slug: 'saloes', name: 'Salões de beleza', icon: '💇' },
      { slug: 'manicure', name: 'Manicure e pedicure', icon: '💅' },
      { slug: 'estetica', name: 'Estética', icon: '✨' },
      { slug: 'sobrancelhas-cilios', name: 'Sobrancelhas e cílios', icon: '👁️' },
      { slug: 'massagem', name: 'Massagem', icon: '💆' },
      { slug: 'tatuagem', name: 'Tatuagem e piercing', icon: '🖋️' },
    ],
  },
  {
    slug: 'juridico',
    name: 'Jurídico',
    icon: '⚖️',
    children: [
      {
        slug: 'advogados',
        name: 'Advogados',
        icon: '⚖️',
        children: [
          { slug: 'advogado-trabalhista', name: 'Trabalhista' },
          { slug: 'advogado-familia', name: 'Família e sucessões' },
          { slug: 'advogado-criminal', name: 'Criminal' },
          { slug: 'advogado-civil', name: 'Civil' },
          { slug: 'advogado-previdenciario', name: 'Previdenciário (INSS)' },
          { slug: 'advogado-tributario', name: 'Tributário' },
          { slug: 'advogado-empresarial', name: 'Empresarial' },
          { slug: 'advogado-consumidor', name: 'Direito do consumidor' },
          { slug: 'advogado-imobiliario', name: 'Imobiliário' },
        ],
      },
      { slug: 'cartorios', name: 'Cartórios e despachantes', icon: '📜' },
    ],
  },
  {
    slug: 'consultoria',
    name: 'Consultoria e escritórios',
    icon: '💼',
    children: [
      { slug: 'contabilidade', name: 'Contabilidade', icon: '📊' },
      { slug: 'consultoria-empresarial', name: 'Consultoria empresarial', icon: '📈' },
      { slug: 'consultoria-financeira', name: 'Consultoria financeira', icon: '💰' },
      { slug: 'imobiliarias', name: 'Imobiliárias', icon: '🏠' },
      { slug: 'seguros', name: 'Corretoras de seguros', icon: '🛡️' },
    ],
  },
  {
    slug: 'educacao',
    name: 'Aulas e cursos',
    icon: '📚',
    children: [
      { slug: 'aulas-particulares', name: 'Aulas particulares', icon: '✏️' },
      { slug: 'idiomas', name: 'Idiomas', icon: '🌎' },
      { slug: 'musica', name: 'Música', icon: '🎵' },
      { slug: 'personal-trainer', name: 'Personal trainer', icon: '🏋️' },
    ],
  },
  {
    slug: 'servicos',
    name: 'Outros serviços',
    icon: '🛠️',
    children: [
      { slug: 'oficinas', name: 'Oficinas mecânicas', icon: '🔧' },
      { slug: 'lava-jato', name: 'Lava-jato', icon: '🚗' },
      { slug: 'pet-shop', name: 'Pet shop e banho e tosa', icon: '🐶' },
      { slug: 'fotografos', name: 'Fotógrafos', icon: '📷' },
      { slug: 'assistencia-tecnica', name: 'Assistência técnica', icon: '📱' },
    ],
  },
];
