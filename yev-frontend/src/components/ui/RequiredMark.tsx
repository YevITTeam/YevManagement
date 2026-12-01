// text-danger is the error red; brand red is reserved for actions (buttons/links).
export function RequiredMark() {
    return (
        <span className="text-danger" aria-hidden="true">
            {" "}
            *
        </span>
    );
}
