import type { Route } from "./+types/home";
import { Worklog } from "~/worklog/worklog";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "WorkLog" },
    { name: "description", content: "Welcome to React Router!" },
  ];
}

export default function Home() {
  return <Worklog />;
}
