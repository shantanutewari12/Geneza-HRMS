/** Tree node: the original record plus the people who report to it. */
export type OrgTreeNode<T extends { id: string; managerId: string | null }> = T & { reports: OrgTreeNode<T>[] };

/**
 * Builds the reporting hierarchy from flat records. People whose manager is missing from the list (for example an
 * exited manager) become roots so nobody disappears from the chart. Reporting loops are cut defensively.
 */
export function buildOrgTree<T extends { id: string; managerId: string | null }>(
    nodes: readonly T[],
): OrgTreeNode<T>[] {
    const ids = new Set(nodes.map((node) => node.id));
    const childrenOf = new Map<string, T[]>();
    const roots: T[] = [];

    for (const node of nodes) {
        if (node.managerId && ids.has(node.managerId) && node.managerId !== node.id) {
            const siblings = childrenOf.get(node.managerId) ?? [];
            siblings.push(node);
            childrenOf.set(node.managerId, siblings);
        } else {
            roots.push(node);
        }
    }

    const visited = new Set<string>();
    const build = (node: T): OrgTreeNode<T> => {
        visited.add(node.id);
        const reports = (childrenOf.get(node.id) ?? []).filter((child) => !visited.has(child.id)).map(build);
        return { ...node, reports };
    };

    const tree = roots.map(build);
    // Anything unreachable from a root is part of a reporting loop: surface it rather than hiding people.
    for (const node of nodes) if (!visited.has(node.id)) tree.push(build(node));
    return tree;
}
