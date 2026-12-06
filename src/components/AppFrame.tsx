import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import type { ReactNode } from "react";
import type { SessionUser } from "#/domain/accounts.server";
import { logoutFn } from "#/domain/auth.functions";

export function AppFrame({
	user,
	children,
}: {
	user: SessionUser | null;
	children: ReactNode;
}) {
	const logout = useServerFn(logoutFn);

	return (
		<>
			<header>
				<nav>
					<Link to="/">Catraca</Link>
					{user === null && (
						<>
							<Link to="/entrar">Entrar</Link>
							<Link to="/cadastro">Criar conta</Link>
						</>
					)}
					{user?.role === "participant" && (
						<a href="/meus-ingressos">Meus ingressos</a>
					)}
					{user?.role === "organizer" && (
						<a href="/organizador">Área do organizador</a>
					)}
					{user && (
						<button type="button" onClick={() => logout()}>
							Sair
						</button>
					)}
				</nav>
			</header>
			{children}
		</>
	);
}
