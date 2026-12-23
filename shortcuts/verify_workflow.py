from pathlib import Path
import plistlib
import sys

workflow = plistlib.loads(Path(sys.argv[1]).read_bytes())
actions = workflow["WFWorkflowActions"]
params = [action.get("WFWorkflowActionParameters", {}) for action in actions]
names = [action["WFWorkflowActionIdentifier"].removeprefix("is.workflow.actions.") for action in actions]
asks = [p for kind, p in zip(names, params) if kind == "ask"]
assert [p["WFAskActionPrompt"] for p in asks] == ["Importe en euros", "Concepto (opcional)", "Fecha del gasto"]
assert asks[0]["WFInputType"] == "Number"
assert asks[1]["WFAskActionDefaultAnswer"] == "Gasto"
assert asks[2]["WFInputType"] == "Date"
default = asks[2]["WFAskActionDefaultAnswerDate"]
assert default["WFSerializationType"] == "WFTextTokenAttachment", default
assert default["Value"]["Type"] == "ActionOutput", default
formatter = params[names.index("format.date")]
assert formatter["WFDateFormatStyle"] == "ISO 8601", formatter
assert formatter["WFISO8601IncludeTime"] is False, formatter
assert formatter["WFDate"]["Value"]["OutputUUID"] == asks[2]["UUID"], formatter
assert names.index("choosefromlist") < params.index(asks[1]) < params.index(asks[2])
reads = [p.get("WFDictionaryKey") for kind, p in zip(names, params) if kind == "getvalueforkey"]
for key in ("status", "options", "requestId", "message"):
    assert key in reads, key
assert "WFPropertyVariableAggrandizement" not in str(actions)
calls = [p for kind, p in zip(names, params) if kind == "downloadurl"]
assert len(calls) == 2 and all(p["WFHTTPMethod"] == "POST" for p in calls)
fields = calls[1]["WFJSONValues"]["Value"]["WFDictionaryFieldValueItems"]
output_for = {
    item["WFKey"]["Value"]["string"]: next(iter(item["WFValue"]["Value"].get("attachmentsByRange", {}).values()), {}).get("OutputUUID")
    for item in fields
}
assert output_for["date"] == formatter["UUID"]
assert output_for["calendarDate"] == asks[2]["UUID"]
assert workflow["WFWorkflowImportQuestions"][0]["ParameterKey"] == "WFTextActionText"
assert params[0]["WFTextActionText"] == ""
print("Verified the numeric prompt, category list, optional concept, date default, API lookups and blank credential.")
