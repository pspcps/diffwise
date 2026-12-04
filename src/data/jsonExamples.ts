import { decodeJsonStrings } from "../utils/decodeJsonStrings";
// Synthetic input shared by the public walkthrough and its runnable example.
export const NESTED_RESPONSE_EXAMPLE =
  '{\n  "coord_id": "demo-42",\n  "body": "{\\"items\\":[{\\"id\\":\\"demo-42\\",\\"address\\":{\\"city\\":\\"Las Vegas\\",\\"countryCode\\":\\"USA\\"},\\"access\\":[{\\"lat\\":36.17225,\\"lng\\":-115.0549}]}]}",\n  "status": 200\n}';
export function exampleJsonSource(search: string): string {
  if (new URLSearchParams(search).get("example") !== "nested-response")
    return "";
  return JSON.stringify(
    decodeJsonStrings(JSON.parse(NESTED_RESPONSE_EXAMPLE)).value,
    null,
    2,
  );
}
