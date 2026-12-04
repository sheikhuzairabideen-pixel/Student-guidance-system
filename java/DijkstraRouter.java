import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.PriorityQueue;

/**
 * Dijkstra shortest-path router for the KU Compass campus walking graph.
 *
 * <p>This module is deliberately dependency-free. The Node.js bridge writes a
 * line protocol to stdin and reads one JSON object from stdout.
 *
 * <pre>
 * NODES &lt;count&gt;
 * &lt;index&gt; &lt;lat&gt; &lt;lon&gt; &lt;name with spaces allowed&gt;
 * ...
 * EDGES &lt;count&gt;
 * &lt;fromIndex&gt; &lt;toIndex&gt; &lt;distanceMetres&gt; &lt;bidirectional 0|1&gt;
 * ...
 * START &lt;index&gt;
 * END &lt;index&gt;
 * </pre>
 *
 * <p>Output:
 *
 * <pre>
 * {"distance":123.4,"visited":42,"path":[{"index":0,"lat":24.9,"lon":67.1,"name":"Gate"}]}
 * </pre>
 *
 * <p>On failure the process prints a JSON error object and exits with status 2.
 *
 * <p>Algorithm: adjacency-list Dijkstra with a binary heap.
 * Time complexity: O((V + E) log V). Space complexity: O(V + E).
 */
public final class DijkstraRouter {

    private static final double INF = Double.POSITIVE_INFINITY;

    private static final class Edge {
        final int to;
        final double weight;

        Edge(int to, double weight) {
            this.to = to;
            this.weight = weight;
        }
    }

    private static final class Node {
        final int index;
        final double lat;
        final double lon;
        final String name;

        Node(int index, double lat, double lon, String name) {
            this.index = index;
            this.lat = lat;
            this.lon = lon;
            this.name = name;
        }
    }

    private static final class QueueEntry {
        final int node;
        final double distance;

        QueueEntry(int node, double distance) {
            this.node = node;
            this.distance = distance;
        }
    }

    private DijkstraRouter() {
    }

    public static void main(String[] args) throws IOException {
        BufferedReader reader = new BufferedReader(
                new InputStreamReader(System.in, StandardCharsets.UTF_8));

        try {
            String header = readNonEmpty(reader);
            if (header == null || !header.startsWith("NODES ")) {
                fail("Expected NODES header");
                return;
            }
            int nodeCount = Integer.parseInt(header.substring("NODES ".length()).trim());
            if (nodeCount <= 0 || nodeCount > 200_000) {
                fail("Invalid node count: " + nodeCount);
                return;
            }

            Node[] nodes = new Node[nodeCount];
            for (int i = 0; i < nodeCount; i++) {
                String line = readNonEmpty(reader);
                if (line == null) {
                    fail("Unexpected end of input while reading nodes");
                    return;
                }
                String[] parts = line.split(" ", 4);
                if (parts.length < 4) {
                    fail("Malformed node line: " + line);
                    return;
                }
                int index = Integer.parseInt(parts[0]);
                if (index < 0 || index >= nodeCount) {
                    fail("Node index out of range: " + index);
                    return;
                }
                double lat = Double.parseDouble(parts[1]);
                double lon = Double.parseDouble(parts[2]);
                String name = parts[3].trim();
                nodes[index] = new Node(index, lat, lon, "-".equals(name) ? null : name);
            }

            String edgeHeader = readNonEmpty(reader);
            if (edgeHeader == null || !edgeHeader.startsWith("EDGES ")) {
                fail("Expected EDGES header");
                return;
            }
            int edgeCount = Integer.parseInt(edgeHeader.substring("EDGES ".length()).trim());
            if (edgeCount < 0 || edgeCount > 1_000_000) {
                fail("Invalid edge count: " + edgeCount);
                return;
            }

            List<List<Edge>> adjacency = new ArrayList<>(nodeCount);
            for (int i = 0; i < nodeCount; i++) {
                adjacency.add(new ArrayList<>());
            }

            for (int i = 0; i < edgeCount; i++) {
                String line = readNonEmpty(reader);
                if (line == null) {
                    fail("Unexpected end of input while reading edges");
                    return;
                }
                String[] parts = line.trim().split("\\s+");
                if (parts.length < 3) {
                    fail("Malformed edge line: " + line);
                    return;
                }
                int from = Integer.parseInt(parts[0]);
                int to = Integer.parseInt(parts[1]);
                double weight = Double.parseDouble(parts[2]);
                boolean bidirectional = parts.length < 4 || "1".equals(parts[3]);
                if (from < 0 || from >= nodeCount || to < 0 || to >= nodeCount) {
                    fail("Edge endpoint out of range: " + line);
                    return;
                }
                if (weight <= 0 || Double.isNaN(weight) || Double.isInfinite(weight)) {
                    fail("Invalid edge weight: " + weight);
                    return;
                }
                adjacency.get(from).add(new Edge(to, weight));
                if (bidirectional) {
                    adjacency.get(to).add(new Edge(from, weight));
                }
            }

            String startHeader = readNonEmpty(reader);
            String endHeader = readNonEmpty(reader);
            if (startHeader == null || endHeader == null
                    || !startHeader.startsWith("START ") || !endHeader.startsWith("END ")) {
                fail("Expected START and END lines");
                return;
            }
            int start = Integer.parseInt(startHeader.substring("START ".length()).trim());
            int end = Integer.parseInt(endHeader.substring("END ".length()).trim());
            if (start < 0 || start >= nodeCount || end < 0 || end >= nodeCount) {
                fail("START/END out of range");
                return;
            }

            solve(nodes, adjacency, start, end);
        } catch (NumberFormatException ex) {
            fail("Invalid number in input: " + ex.getMessage());
        }
    }

    private static void solve(Node[] nodes, List<List<Edge>> adjacency, int start, int end) {
        int n = nodes.length;
        double[] dist = new double[n];
        int[] previous = new int[n];
        boolean[] settled = new boolean[n];
        Arrays.fill(dist, INF);
        Arrays.fill(previous, -1);
        dist[start] = 0.0;

        PriorityQueue<QueueEntry> queue = new PriorityQueue<>(
                Comparator.comparingDouble(entry -> entry.distance));
        queue.add(new QueueEntry(start, 0.0));
        int visited = 0;

        while (!queue.isEmpty()) {
            QueueEntry current = queue.poll();
            if (settled[current.node]) {
                continue;
            }
            settled[current.node] = true;
            visited++;

            if (current.node == end) {
                break;
            }

            for (Edge edge : adjacency.get(current.node)) {
                if (settled[edge.to]) {
                    continue;
                }
                double candidate = current.distance + edge.weight;
                if (candidate < dist[edge.to]) {
                    dist[edge.to] = candidate;
                    previous[edge.to] = current.node;
                    queue.add(new QueueEntry(edge.to, candidate));
                }
            }
        }

        if (dist[end] == INF) {
            fail("No path exists between the selected nodes");
            return;
        }

        // Reconstruct the path from end back to start.
        List<Integer> reversed = new ArrayList<>();
        for (int at = end; at != -1; at = previous[at]) {
            reversed.add(at);
            if (at == start) {
                break;
            }
        }
        if (reversed.isEmpty() || reversed.get(reversed.size() - 1) != start) {
            fail("Failed to reconstruct the path");
            return;
        }

        StringBuilder json = new StringBuilder(256);
        json.append("{\"distance\":").append(round(dist[end]))
                .append(",\"visited\":").append(visited)
                .append(",\"path\":[");
        for (int i = reversed.size() - 1; i >= 0; i--) {
            Node node = nodes[reversed.get(i)];
            if (node == null) {
                fail("Path references an unknown node");
                return;
            }
            if (i != reversed.size() - 1) {
                json.append(',');
            }
            json.append("{\"index\":").append(node.index)
                    .append(",\"lat\":").append(node.lat)
                    .append(",\"lon\":").append(node.lon)
                    .append(",\"name\":");
            if (node.name == null) {
                json.append("null");
            } else {
                json.append('"').append(escape(node.name)).append('"');
            }
            json.append('}');
        }
        json.append("]}");
        System.out.println(json);
    }

    private static String readNonEmpty(BufferedReader reader) throws IOException {
        String line;
        while ((line = reader.readLine()) != null) {
            if (!line.trim().isEmpty()) {
                return line.trim();
            }
        }
        return null;
    }

    private static double round(double value) {
        return Math.round(value * 10.0) / 10.0;
    }

    private static String escape(String value) {
        StringBuilder out = new StringBuilder(value.length() + 8);
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            switch (c) {
                case '"' -> out.append("\\\"");
                case '\\' -> out.append("\\\\");
                case '\n' -> out.append("\\n");
                case '\r' -> out.append("\\r");
                case '\t' -> out.append("\\t");
                default -> {
                    if (c < 0x20) {
                        out.append(String.format("\\u%04x", (int) c));
                    } else {
                        out.append(c);
                    }
                }
            }
        }
        return out.toString();
    }

    private static void fail(String message) {
        System.out.println("{\"error\":\"" + escape(message) + "\"}");
        System.exit(2);
    }
}
