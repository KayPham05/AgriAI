import re

_METHOD_MODIFIERS = frozenset({
    "public", "static", "async", "virtual", "override", "sealed", "new", "extern", "unsafe", "partial",
})
_NON_METHOD_DECLARATION_KEYWORDS = frozenset({
    "class", "struct", "record", "interface", "enum", "delegate", "event", "operator",
})
_XUNIT_TEST_ATTR_RE = re.compile(
    r"^(?:method\s*:\s*)?(?:[\w.]+\.)?(Fact|Theory|InlineData|MemberData|ClassData)(?:Attribute)?\s*(?:\(|$)"
)


def _consume_csharp_interpolated_string(source: str, index: int, is_verbatim: bool) -> tuple[int, str]:
    n = len(source)
    pos = index + (3 if is_verbatim else 2)
    newlines = 0
    while pos < n:
        ch = source[pos]
        if ch == "\n":
            newlines += 1
            pos += 1
        elif is_verbatim and source.startswith('""', pos):
            pos += 2
        elif not is_verbatim and ch == "\\" and pos + 1 < n:
            if source[pos + 1] == "\n":
                newlines += 1
            pos += 2
        elif ch == '"':
            return (pos + 1, '""' + "\n" * newlines)
        elif source.startswith("{{", pos) or source.startswith("}}", pos):
            pos += 2
        elif ch == "{":
            pos += 1
            depth = 1
            while pos < n and depth > 0:
                nested = _consume_csharp_string_or_comment(source, pos)
                if nested is not None:
                    pos, repl = nested
                    newlines += repl.count("\n")
                    continue
                if source[pos] == "\n":
                    newlines += 1
                elif source[pos] == "{":
                    depth += 1
                elif source[pos] == "}":
                    depth -= 1
                pos += 1
        else:
            pos += 1
    return (n, '""' + "\n" * newlines)


def _consume_csharp_string_or_comment(source: str, index: int) -> tuple[int, str] | None:
    n = len(source)
    if source.startswith("//", index):
        end = source.find("\n", index + 2)
        return (n if end == -1 else end, "")
    if source.startswith("/*", index):
        end = source.find("*/", index + 2)
        next_index = n if end == -1 else end + 2
        newlines = source[index:next_index].count("\n")
        return (next_index, "\n" * newlines if newlines else " ")

    # Raw string literals: optional $ prefix(es) followed by 3+ quotes.
    j = index
    while j < n and source[j] == "$":
        j += 1
    k = j
    while k < n and source[k] == '"':
        k += 1
    quote_count = k - j
    if quote_count >= 3:
        end = source.find('"' * quote_count, k)
        if end == -1:
            return (n, '""')
        end_pos = end + quote_count
        while end_pos < n and source[end_pos] == '"':
            end_pos += 1
        return (end_pos, '""' + "\n" * source[index:end_pos].count("\n"))

    # Interpolated strings: $"...", $@"...", @$"...".
    is_verbatim_interp = source.startswith('$@"', index) or source.startswith('@$"', index)
    if is_verbatim_interp or source.startswith('$"', index):
        return _consume_csharp_interpolated_string(source, index, is_verbatim_interp)

    if source.startswith('@"', index):
        pos = index + 2
        newlines = 0
        while pos < n:
            if source[pos] == "\n":
                newlines += 1
                pos += 1
            elif source.startswith('""', pos):
                pos += 2
            elif source[pos] == '"':
                return (pos + 1, '""' + "\n" * newlines)
            else:
                pos += 1
        return (n, '""' + "\n" * newlines)

    if source[index] in {'"', "'"}:
        quote = source[index]
        pos = index + 1
        while pos < n:
            if source[pos] == "\\" and pos + 1 < n:
                pos += 2
            elif source[pos] == quote:
                return (pos + 1, quote * 2)
            else:
                pos += 1
        return (n, quote * 2)

    return None


def _strip_csharp_comments_and_strings(source: str) -> str:
    text = source.lstrip("\ufeff")
    n = len(text)
    out: list[str] = []
    pos = 0
    at_line_start = True
    while pos < n:
        consumed = _consume_csharp_string_or_comment(text, pos)
        if consumed is not None:
            pos, replacement = consumed
            out.append(replacement)
            if "\n" in replacement:
                at_line_start = True
            elif replacement.strip():
                at_line_start = False
            continue
        if at_line_start and text[pos] == "#":
            end = text.find("\n", pos)
            pos = n if end == -1 else end
            continue
        ch = text[pos]
        out.append(ch)
        if ch == "\n":
            at_line_start = True
        elif ch not in " \t\r":
            at_line_start = False
        pos += 1
    return "".join(out)


def _find_matching_brace(text: str, open_index: int) -> int | None:
    depth = 0
    for index in range(open_index, len(text)):
        ch = text[index]
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                return index
    return None


def _mask_nested_braces(text: str) -> str:
    chars: list[str] = []
    depth = 0
    for ch in text:
        if ch == "{":
            chars.append("{" if depth == 0 else " ")
            depth += 1
        elif ch == "}":
            depth = max(depth - 1, 0)
            chars.append("}" if depth == 0 else " ")
        else:
            chars.append(ch if depth == 0 or ch == "\n" else " ")
    return "".join(chars)


def _extract_namespace_scopes(clean_source: str, namespace: str | None) -> list[str]:
    masked = _mask_nested_braces(clean_source)
    if namespace is not None:
        scopes: list[str] = []
        pattern = re.compile(rf"(?m)^\s*namespace\s+{re.escape(namespace)}\s*([;{{])")
        for match in pattern.finditer(masked):
            if match.group(1) == ";":
                scopes.append(clean_source[match.end():])
            else:
                close_idx = _find_matching_brace(clean_source, match.end() - 1)
                if close_idx is not None:
                    scopes.append(clean_source[match.end():close_idx])
        return scopes

    scopes = [clean_source]
    block_ns_re = re.compile(r"(?m)^\s*namespace\s+[\w.]+\s*\{")
    for match in block_ns_re.finditer(masked):
        close_idx = _find_matching_brace(clean_source, match.end() - 1)
        if close_idx is not None:
            scopes.extend(_extract_namespace_scopes(clean_source[match.end():close_idx], None))
    return scopes


def _extract_public_class_bodies(scope_text: str, class_name: str) -> list[str]:
    masked = _mask_nested_braces(scope_text)
    pattern = re.compile(
        rf"\bpublic\s+(?:(?:sealed|partial)\s+)*class\s+{re.escape(class_name)}(?!\w)[^{{}};]*\{{"
    )
    bodies: list[str] = []
    for match in pattern.finditer(masked):
        close_idx = _find_matching_brace(scope_text, match.end() - 1)
        if close_idx is not None:
            bodies.append(scope_text[match.end():close_idx])
    return bodies


def _skip_to_statement_end(text: str, start: int) -> int:
    n = len(text)
    pos = start
    paren_depth = 0
    bracket_depth = 0
    brace_depth = 0
    while pos < n:
        ch = text[pos]
        if ch == "(":
            paren_depth += 1
        elif ch == ")":
            paren_depth = max(paren_depth - 1, 0)
        elif ch == "[":
            bracket_depth += 1
        elif ch == "]":
            bracket_depth = max(bracket_depth - 1, 0)
        elif ch == "{":
            brace_depth += 1
        elif ch == "}":
            brace_depth = max(brace_depth - 1, 0)
        elif ch == ";" and paren_depth == 0 and bracket_depth == 0 and brace_depth == 0:
            return pos + 1
        pos += 1
    return n


def _iter_class_members(class_body: str):
    member_view = _mask_nested_braces(class_body)
    n = len(member_view)
    pos = 0
    while pos < n:
        while pos < n and member_view[pos] in " \t\r\n;":
            pos += 1
        if pos >= n:
            break

        attributes: list[str] = []
        while pos < n and member_view[pos] == "[":
            depth = 1
            start_attr = pos + 1
            pos += 1
            while pos < n and depth > 0:
                if member_view[pos] == "[":
                    depth += 1
                elif member_view[pos] == "]":
                    depth -= 1
                pos += 1
            if depth != 0:
                return
            attributes.append(member_view[start_attr : pos - 1])
            while pos < n and member_view[pos] in " \t\r\n":
                pos += 1

        header_start = pos
        paren_depth = 0
        bracket_depth = 0
        while pos < n:
            ch = member_view[pos]
            if ch == "(":
                paren_depth += 1
            elif ch == ")":
                paren_depth = max(paren_depth - 1, 0)
            elif ch == "[":
                bracket_depth += 1
            elif ch == "]":
                bracket_depth = max(bracket_depth - 1, 0)
            elif paren_depth == 0 and bracket_depth == 0:
                if ch == "{":
                    yield attributes, member_view[header_start:pos].strip()
                    close_idx = _find_matching_brace(member_view, pos)
                    if close_idx is None:
                        return
                    pos = close_idx + 1
                    probe = pos
                    while probe < n and member_view[probe] in " \t\r\n":
                        probe += 1
                    if probe < n and member_view[probe] == "=":
                        pos = _skip_to_statement_end(member_view, probe + 1)
                    break
                if member_view.startswith("=>", pos):
                    yield attributes, member_view[header_start:pos].strip()
                    pos = _skip_to_statement_end(member_view, pos + 2)
                    break
                if ch == ";":
                    yield attributes, member_view[header_start:pos].strip()
                    pos += 1
                    break
            pos += 1


def _xunit_attributes(attributes: list[str]) -> list[str]:
    names = []
    for attr_section in attributes:
        parts: list[str] = []
        start = 0
        paren_depth = 0
        for index, ch in enumerate(attr_section):
            if ch == "(":
                paren_depth += 1
            elif ch == ")":
                paren_depth = max(paren_depth - 1, 0)
            elif ch == "," and paren_depth == 0:
                parts.append(attr_section[start:index])
                start = index + 1
        parts.append(attr_section[start:])
        for part in parts:
            if match := _XUNIT_TEST_ATTR_RE.match(part.strip()):
                names.append(match[1])
    return names


def _is_public_method_header(header: str, method_name: str) -> bool:
    prefix, sep, _ = header.partition("(")
    if not sep or "=" in prefix:
        return False
    prefix_clean = re.sub(r"<\s*[\w.,?\s<>]+\s*>$", "", prefix.strip())
    match = re.match(rf"^(?P<lead>.+?)\s+{re.escape(method_name)}$", prefix_clean)
    if not match:
        return False
    lead = match.group("lead").strip()
    while "<" in lead:
        next_lead = re.sub(r"<[^<>]*>", "", lead)
        if next_lead == lead:
            break
        lead = next_lead
    tokens = lead.split()
    if len(tokens) < 2:
        return False
    modifiers, return_type = tokens[:-1], tokens[-1]
    if "public" not in modifiers or any(mod not in _METHOD_MODIFIERS for mod in modifiers):
        return False
    return return_type not in _NON_METHOD_DECLARATION_KEYWORDS


def _public_test_attributes(class_body: str, method_name: str) -> list[str] | None:
    for attributes, header in _iter_class_members(class_body):
        if _is_public_method_header(header, method_name):
            names = _xunit_attributes(attributes)
            if "Fact" in names or "Theory" in names:
                return names
    return None


def _validate_dotnet_selector_in_source(
    selector: str, source_text: str, *, min_trx_matches: int | None = None,
) -> str | None:
    clean = str(selector or "").strip()
    if clean.startswith("FullyQualifiedName="):
        target = clean.split("=", 1)[1].strip()
        parts = target.split(".")
        if len(parts) < 3 or any(not part for part in parts):
            return f"exact selector must include namespace.Class.Method: {selector!r}"
        namespace: str | None = ".".join(parts[:-2])
        class_name, method_name = parts[-2], parts[-1]
    elif clean.startswith("FullyQualifiedName~"):
        target = clean.split("~", 1)[1].strip()
        parts = target.split(".")
        if len(parts) < 2 or any(not part for part in parts):
            return f"substring selector must include at least Class.Method: {selector!r}"
        namespace = ".".join(parts[:-2]) if len(parts) >= 3 else None
        class_name, method_name = parts[-2], parts[-1]
    else:
        return f"unsupported dotnet selector syntax: {selector!r}"

    clean_source = _strip_csharp_comments_and_strings(source_text)
    scopes = _extract_namespace_scopes(clean_source, namespace)
    if not scopes:
        return f"namespace {namespace!r} not found in source for {selector!r}"
    class_bodies: list[str] = []
    for scope in scopes:
        class_bodies.extend(_extract_public_class_bodies(scope, class_name))
    if not class_bodies:
        return f"public class {class_name!r} not found in source for {selector!r}"
    for body in class_bodies:
        if names := _public_test_attributes(body, method_name):
            if min_trx_matches is not None and not {"MemberData", "ClassData"}.intersection(names):
                expected_rows = names.count("InlineData") if "Theory" in names else 1
                if min_trx_matches != expected_rows:
                    return f"{selector!r} requires min_trx_matches={expected_rows}, got {min_trx_matches}"
            return None
    return f"public [Fact]/[Theory] test method {method_name!r} not found in class {class_name!r} for {selector!r}"
