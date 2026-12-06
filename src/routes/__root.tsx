import {
	createRootRouteWithContext,
	HeadContent,
	Outlet,
	Scripts,
} from "@tanstack/react-router";
import { AppFrame } from "#/components/AppFrame";
import type { SessionUser } from "#/domain/accounts.server";
import { getCurrentUserFn } from "#/domain/auth.functions";

import appCss from "../styles.css?url";

export const Route = createRootRouteWithContext<{
	user: SessionUser | null;
}>()({
	beforeLoad: async () => ({ user: await getCurrentUserFn() }),
	head: () => ({
		meta: [
			{
				charSet: "utf-8",
			},
			{
				name: "viewport",
				content: "width=device-width, initial-scale=1",
			},
			{
				title: "Catraca",
			},
		],
		links: [
			{
				rel: "stylesheet",
				href: appCss,
			},
		],
	}),
	component: RootComponent,
	shellComponent: RootDocument,
});

function RootComponent() {
	const { user } = Route.useRouteContext();
	return (
		<AppFrame user={user}>
			<Outlet />
		</AppFrame>
	);
}

function RootDocument({ children }: { children: React.ReactNode }) {
	return (
		<html lang="pt-BR">
			<head>
				<HeadContent />
			</head>
			<body>
				{children}

				<Scripts />
			</body>
		</html>
	);
}
