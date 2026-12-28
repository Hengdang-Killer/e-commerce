
const currencyFormatter =
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",

        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });

export function money(
    value: string | number
): string {
    return currencyFormatter.format(
        Number(value)
    );
}

export function formatDate(
    value: string
): string {
    return new Intl.DateTimeFormat(
        "en-IN",

        {
            dateStyle: "medium",
            timeStyle: "short"
        }
    ).format(new Date(value));
}

export function shortId(id: string): string {
    return id.slice(0, 8).toUpperCase();
}
