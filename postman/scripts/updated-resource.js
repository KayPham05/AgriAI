// Independently stated response contracts for PUT and the subsequent GET.
const runId = pm.variables.get('fixtureRunId');
const expectedUpdates = {
  plant: {
    id: pm.variables.get('plantId'), name: pm.variables.get('plantUpdatedName'),
    vietnameseName: 'Cà chua mẫu Postman (Updated)', scientificName: 'Solanum lycopersicum L.',
    description: 'Updated plant description for run ' + runId, isActive: true, category: 'Khác',
  },
  disease: {
    id: pm.variables.get('diseaseId'), name: pm.variables.get('diseaseUpdatedName'),
    vietnameseName: 'Bệnh mẫu Postman (Updated)', description: 'Updated disease description for run ' + runId,
    symptoms: 'Updated symptoms', treatment: 'Updated treatment', prevention: 'Updated prevention',
    isActive: true, conditionType: 'Disease',
  },
  medicine: {
    id: pm.variables.get('medicineId'), productName: pm.variables.get('medicineUpdatedName'),
    activeIngredient: 'Azoxystrobin 25%', targetUse: 'Updated tomato fungal target use',
    sourceUrl: 'https://example.com/medicine-source-updated', safetyWarning: 'Updated safety warning',
    labelReference: 'Label ref #002',
  },
  knowledge: {
    id: pm.variables.get('knowledgeDocumentId'), title: pm.variables.get('knowledgeDocUpdatedTitle'),
    content: 'Updated tomato disease management guide for run ' + runId + '.',
    sourceUrl: 'https://example.com/knowledge-source-updated', plantDiseaseIds: [pm.variables.get('plantDiseaseId')],
  },
};
const updatedBody = safeJson();
pm.test('All updated fields match the resource contract', function () {
  pm.expect(pm.response.code).to.eql(200);
  for (const [field, expected] of Object.entries(expectedUpdates[updatedResource])) {
    pm.expect(updatedBody && updatedBody[field], field).to.eql(expected);
  }
});
