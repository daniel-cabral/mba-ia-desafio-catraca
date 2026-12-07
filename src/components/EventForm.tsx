import { useState } from "react";
import type {
	EventField,
	EventInput,
	FieldError,
} from "#/domain/events.server";

export type EventFormProps = {
	initial?: EventInput;
	submitLabel: string;
	onSubmit: (input: EventInput) => void;
	fields?: Partial<Record<EventField, FieldError>>;
	message?: string;
	pending?: boolean;
};

const FIELD_TEXT: Record<EventField, Partial<Record<FieldError, string>>> = {
	name: { required: "Informe o nome do evento" },
	location: { required: "Informe o local" },
	startsAt: {
		required: "Informe a data e hora de início",
		invalid: "Informe a data e hora de início",
		not_future: "A data de início precisa estar no futuro",
	},
	capacity: {
		required: "A lotação deve ser um número inteiro maior ou igual a 1",
		invalid: "A lotação deve ser um número inteiro maior ou igual a 1",
	},
	price: {
		required: "O preço deve ser um valor em reais maior que zero",
		invalid: "O preço deve ser um valor em reais maior que zero",
	},
};

export function EventForm({
	initial,
	submitLabel,
	onSubmit,
	fields,
	message,
	pending,
}: EventFormProps) {
	const [values, setValues] = useState<EventInput>(
		initial ?? {
			name: "",
			startsAt: "",
			location: "",
			capacity: "",
			price: "",
		},
	);
	const error = (field: EventField) => {
		const kind = fields?.[field];
		return kind ? FIELD_TEXT[field][kind] : undefined;
	};
	const input = (
		field: EventField,
		label: string,
		type: "text" | "datetime-local" = "text",
	) => (
		<label>
			{label}
			<input
				name={field}
				type={type}
				value={values[field]}
				onChange={(e) => setValues({ ...values, [field]: e.target.value })}
			/>
			{error(field) && <span role="alert">{error(field)}</span>}
		</label>
	);

	return (
		<form
			noValidate
			onSubmit={(e) => {
				e.preventDefault();
				onSubmit(values);
			}}
		>
			{input("name", "Nome")}
			{input("startsAt", "Data e hora de início", "datetime-local")}
			{input("location", "Local")}
			{input("capacity", "Lotação")}
			{input("price", "Preço (R$)")}
			{message && <p role="alert">{message}</p>}
			<button type="submit" disabled={pending}>
				{submitLabel}
			</button>
		</form>
	);
}
