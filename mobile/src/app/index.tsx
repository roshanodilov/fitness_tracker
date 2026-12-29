import { Redirect } from 'expo-router';

import { homeFor, useSession } from '@/lib/session';

export default function Index() {
  const { me } = useSession();
  return <Redirect href={me ? homeFor(me) : '/sign-in'} />;
}
