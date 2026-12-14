import com.sun.source.util.JavacTask;
import java.nio.file.*;
import java.util.*;
import java.util.stream.*;
import javax.lang.model.element.*;
import javax.lang.model.type.*;
import javax.lang.model.util.*;
import javax.tools.*;

/**
 * Writes the public API of common JDK packages as JSON for autocomplete.
 * Uses --release, so any newer JDK can describe the version the server runs:
 *
 *   java client/tools/GenerateApiIndex.java 21 client/src/java/jdk.json
 *
 * Format, by simple name ("Map.Entry" for nested types):
 *   { "p": package, "k": kind, "t": [type parameters], "s": [supertypes],
 *     "m": [[name, [parameter types], return type, static]], "f": [[name, type, static]],
 *     "c": [[constructor parameter types]] }
 */
public class GenerateApiIndex {
    static final List<String> PACKAGES = List.of(
        "java.lang", "java.util", "java.util.function", "java.util.stream", "java.util.regex",
        "java.util.concurrent", "java.util.concurrent.atomic", "java.util.concurrent.locks",
        "java.io", "java.nio.file", "java.nio.charset", "java.math", "java.text",
        "java.time", "java.time.format", "java.time.temporal");

    static final Map<String, String> types = new TreeMap<>();

    public static void main(String[] args) throws Exception {
        var compiler = ToolProvider.getSystemJavaCompiler();
        var unit = new SimpleJavaFileObject(java.net.URI.create("string:///X.java"), JavaFileObject.Kind.SOURCE) {
            @Override public CharSequence getCharContent(boolean ignore) { return "class X {}"; }
        };
        var task = (JavacTask) compiler.getTask(null, null, null, List.of("--release", args[0], "-proc:none"), null, List.of(unit));
        task.analyze();
        Elements elements = task.getElements();
        for (String name : PACKAGES) {
            for (Element e : elements.getPackageElement(name).getEnclosedElements()) add((TypeElement) e, name, "", elements);
        }
        Files.writeString(Path.of(args[1]), types.entrySet().stream()
            .map(e -> quote(e.getKey()) + ":" + e.getValue()).collect(Collectors.joining(",\n", "{\n", "\n}\n")));
        System.out.println(types.size() + " types");
    }

    static boolean visible(Element e) {
        return e.getModifiers().contains(Modifier.PUBLIC);
    }

    static void add(TypeElement type, String pkg, String outer, Elements elements) {
        if (!visible(type)) return;
        String name = outer + type.getSimpleName();
        var supers = new ArrayList<String>();
        if (type.getSuperclass().getKind() != TypeKind.NONE) supers.add(show(type.getSuperclass()));
        type.getInterfaces().forEach(i -> supers.add(show(i)));

        var methods = new LinkedHashSet<String>();
        var fields = new ArrayList<String>();
        var constructors = new ArrayList<String>();
        for (Element e : type.getEnclosedElements()) {
            if (e instanceof TypeElement nested) add(nested, pkg, name + ".", elements);
            if (!visible(e) || elements.isDeprecated(e)) continue;
            int isStatic = e.getModifiers().contains(Modifier.STATIC) ? 1 : 0;
            if (e instanceof ExecutableElement x) {
                String params = params(x);
                if (x.getKind() == ElementKind.CONSTRUCTOR) constructors.add(params);
                else methods.add("[" + quote(x.getSimpleName().toString()) + "," + params + "," + quote(show(x.getReturnType())) + "," + isStatic + "]");
            } else if (e instanceof VariableElement v) {
                fields.add("[" + quote(v.getSimpleName().toString()) + "," + quote(show(v.asType())) + "," + isStatic + "]");
            }
        }
        String kind = switch (type.getKind()) {
            case INTERFACE -> "interface";
            case ENUM -> "enum";
            case ANNOTATION_TYPE -> "annotation";
            default -> type.getModifiers().contains(Modifier.ABSTRACT) ? "abstract" : "class";
        };
        types.putIfAbsent(name, "{\"p\":" + quote(pkg) + ",\"k\":" + quote(kind)
            + ",\"t\":" + list(type.getTypeParameters().stream().map(t -> t.getSimpleName().toString()))
            + ",\"s\":" + list(supers.stream()) + ",\"m\":[" + String.join(",", methods) + "],\"f\":[" + String.join(",", fields)
            + "],\"c\":[" + String.join(",", constructors) + "]}");
    }

    static String params(ExecutableElement x) {
        var shown = x.getParameters().stream().map(p -> show(p.asType())).collect(Collectors.toCollection(ArrayList::new));
        if (x.isVarArgs()) shown.set(shown.size() - 1, shown.getLast().replaceFirst("\\[]$", "..."));
        return list(shown.stream());
    }

    /** A type as written in source, without package names. */
    static String show(TypeMirror type) {
        return switch (type) {
            case ArrayType a -> show(a.getComponentType()) + "[]";
            case WildcardType w -> w.getExtendsBound() != null ? "? extends " + show(w.getExtendsBound())
                : w.getSuperBound() != null ? "? super " + show(w.getSuperBound()) : "?";
            case TypeVariable v -> v.asElement().getSimpleName().toString();
            case DeclaredType d -> {
                String name = d.asElement().getSimpleName().toString();
                for (Element o = d.asElement().getEnclosingElement(); o instanceof TypeElement; o = o.getEnclosingElement()) name = o.getSimpleName() + "." + name;
                var args = d.getTypeArguments();
                yield args.isEmpty() ? name : name + args.stream().map(GenerateApiIndex::show).collect(Collectors.joining(",", "<", ">"));
            }
            default -> type.getKind().isPrimitive() || type.getKind() == TypeKind.VOID ? type.getKind().name().toLowerCase() : type.toString();
        };
    }

    static String list(Stream<String> values) {
        return values.map(GenerateApiIndex::quote).collect(Collectors.joining(",", "[", "]"));
    }

    static String quote(String s) {
        return "\"" + s + "\"";
    }
}
