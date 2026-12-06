import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
	const { user } = Route.useRouteContext();
	return (
		<main>
			<h1>Catraca</h1>
			{user && <p>Olá, {user.name}</p>}
		</main>
	);
}
