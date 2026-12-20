import { Redirect } from 'expo-router';
import { useApp } from '../context/AppContext';

/** Empresa vai para o painel; cliente (ou visitante) vai para a busca. */
export default function Index() {
  const { profile } = useApp();
  if (profile?.role === 'business') return <Redirect href="/painel" />;
  return <Redirect href="/inicio" />;
}
