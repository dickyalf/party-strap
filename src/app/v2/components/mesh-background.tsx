/** Three blurred, slowly drifting color blobs behind the whole shell — the
 *  reference's `.cb-mesh`. Colors come from the active palette/theme via
 *  `--v2-mesh-a/b/c` (v2.css), so this one markup fragment works for every
 *  combination. */
export default function MeshBackground() {
  return (
    <div className="v2-mesh" aria-hidden="true">
      <i />
      <i />
      <i />
    </div>
  );
}
