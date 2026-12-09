import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_organizer")({
	beforeLoad: ({ context, location }) => {
		if (!context.user) {
			throw redirect({ to: "/entrar", search: { redirect: location.href } });
		}
		if (context.user.role !== "organizer") {
			throw redirect({ to: "/meus-ingressos" });
		}
	},
	component: OrganizerLayout,
});

function OrganizerLayout() {
	return (
		<div data-testid="organizer-area">
			<Outlet />
		</div>
	);
}
