
export async function sf_copy_text(text) {
    await navigator.clipboard.writeText(text);
}
