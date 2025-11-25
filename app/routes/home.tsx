import { type LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { AppLayout } from "~/components/layout/AppLayout";
import { db } from "~/lib/db.server";

export async function loader({ request }: LoaderFunctionArgs) {
  const documents = await db.getDocuments();
  const chats = await db.getChats();
  const apis = await db.getApis();
  return { documents, chats, apis };
}

export default function Home() {
  const { documents, chats, apis } = useLoaderData<typeof loader>();
  return <AppLayout documents={documents} chats={chats} apis={apis} />;
}
