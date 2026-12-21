// Lê o app.json e, só quando EXPO_BASE_URL estiver definida, publica o site
// num subcaminho (ex.: GitHub Pages em https://usuario.github.io/app-agendamento/).
// Sem a variável (Vercel, Android), nada muda.
module.exports = ({ config }) => {
  const baseUrl = process.env.EXPO_BASE_URL;
  if (!baseUrl) return config;
  return { ...config, experiments: { ...config.experiments, baseUrl } };
};
