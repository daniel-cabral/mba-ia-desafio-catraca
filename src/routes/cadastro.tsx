import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { signUpFn } from "#/domain/auth.functions";

export const Route = createFileRoute("/cadastro")({ component: SignUp });

function SignUp() {
	const signUp = useServerFn(signUpFn);
	const [error, setError] = useState<string | null>(null);

	return (
		<main>
			<h1>Criar conta</h1>
			<form
				onSubmit={async (event) => {
					event.preventDefault();
					const form = new FormData(event.currentTarget);
					const result = await signUp({
						data: {
							name: String(form.get("name")),
							email: String(form.get("email")),
							password: String(form.get("password")),
						},
					});
					// A successful sign-up redirects, so only failures return here.
					if (result?.error === "email_taken") {
						setError("E-mail já cadastrado");
					} else {
						setError(
							"Confira o nome, o e-mail e a senha (mínimo de 8 caracteres)",
						);
					}
				}}
			>
				<label>
					Nome
					<input name="name" required />
				</label>
				<label>
					E-mail
					<input name="email" type="email" required />
				</label>
				<label>
					Senha
					<input name="password" type="password" required minLength={8} />
				</label>
				{error && <p role="alert">{error}</p>}
				<button type="submit">Criar conta</button>
			</form>
		</main>
	);
}
