import { notFound } from 'next/navigation';
import ProfileContent from '../ProfileContent';

export default async function PublicProfilePage({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  const canonical = address.toLowerCase();
  if (!/^g1[0-9a-z]{38}$/.test(canonical)) notFound();
  return <ProfileContent key={canonical} profileAddress={canonical} />;
}
