import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { organizerMiddleware } from "#/domain/auth.functions";

const getOrganizerHomeFn = createServerFn({ method: "GET" })
	.middleware([organizerMiddleware])
	.handler(async ({ context }) => ({ name: context.user.name }));

export const Route = createFileRoute("/_organizer/organizador/")({
	loader: () => getOrganizerHomeFn(),
	component: OrganizerHome,
});

function OrganizerHome() {
	const { name } = Route.useLoaderData();
	return (
		<main>
			<h1>Organizador</h1>
			<p>Olá, {name}</p>
			<Link to="/organizador/eventos">Meus eventos</Link>
		</main>
	);
}
