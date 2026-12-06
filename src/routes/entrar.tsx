import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { loginFn, sanitizeRedirect } from "#/domain/auth.functions";

export const Route = createFileRoute("/entrar")({
	validateSearch: (search: Record<string, unknown>): { redirect?: string } =>
		search.redirect === undefined
			? {}
			: { redirect: sanitizeRedirect(search.redirect) },
	component: Login,
});

function Login() {
	const login = useServerFn(loginFn);
	const search = Route.useSearch();
	const [error, setError] = useState<string | null>(null);

	return (
		<main>
			<h1>Entrar</h1>
			<form
				onSubmit={async (event) => {
					event.preventDefault();
					const form = new FormData(event.currentTarget);
					await login({
						data: {
							email: String(form.get("email")),
							password: String(form.get("password")),
							redirect: search.redirect,
						},
					});
					// A successful login redirects, so only failures return here.
					setError("E-mail ou senha inválidos");
				}}
			>
				<label>
					E-mail
					<input name="email" type="email" required />
				</label>
				<label>
					Senha
					<input name="password" type="password" required />
				</label>
				{error && <p role="alert">{error}</p>}
				<button type="submit">Entrar</button>
			</form>
		</main>
	);
}
