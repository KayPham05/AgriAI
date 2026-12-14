using AgriVision.Application.Common;
using AgriVision.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace AgriVision.Infrastructure.Persistence;

public sealed record CatalogContentImportOptions(string Path, bool DryRun);

// Explicit maintenance command: --import-catalog-content <path> [--dry-run].
// Writes only entries a human reviewer approved for their exact current content (contentHash).
// Exit codes: 0 success, 1 failure (message printed), 2 wrong syntax.
public static class CatalogContentImport
{
    public const string Command = "--import-catalog-content";
    public const string Usage = "Usage: --import-catalog-content <path> [--dry-run]";

    private const string LockSql = "LOCK TABLE plants, plant_diseases, diseases, medicines, medicine_uses, " +
        "knowledge_documents, knowledge_document_plant_diseases IN SHARE ROW EXCLUSIVE MODE";

    public static bool TryParseArguments(string[] args, out CatalogContentImportOptions? options, out string? error)
    {
        options = null;
        error = null;
        if (args.Length == 0 || args[0] != Command) { error = Usage; return false; }
        string? path = null;
        var dryRun = false;
        foreach (var argument in args.Skip(1))
        {
            if (argument == "--dry-run" && !dryRun) dryRun = true;
            else if (argument.StartsWith("--", StringComparison.Ordinal)) { error = $"Unknown or repeated option '{argument}'. {Usage}"; return false; }
            else if (path == null) path = argument;
            else { error = $"Only one path is accepted. {Usage}"; return false; }
        }
        if (string.IsNullOrWhiteSpace(path)) { error = Usage; return false; }
        options = new CatalogContentImportOptions(path, dryRun);
        return true;
    }

    // The report goes to `output`; every failure goes to `errorOutput` (stderr in the CLI).
    public static async Task<int> RunAsync(IServiceProvider services, CatalogContentImportOptions options, TextWriter output,
        TextWriter errorOutput, CancellationToken ct = default)
    {
        string json;
        try { json = await File.ReadAllTextAsync(options.Path, ct); }
        // ArgumentException/NotSupportedException: a malformed path, reported like any other unreadable file.
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
        {
            errorOutput.WriteLine($"ERROR: cannot read '{options.Path}': {error.Message}");
            return 1;
        }

        var parsed = CatalogContentFile.Parse(json);
        if (parsed.Content == null)
        {
            errorOutput.WriteLine($"ERROR: the content file is invalid ({parsed.Errors.Count} problem(s)):");
            foreach (var problem in parsed.Errors) errorOutput.WriteLine($"  - {problem}");
            return 1;
        }

        await using var scope = services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var report = new Report();
        try
        {
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            await db.Database.ExecuteSqlRawAsync("SET LOCAL lock_timeout = '15s'", ct);
            await db.Database.ExecuteSqlRawAsync(LockSql, ct);
            await ApplyAsync(db, parsed.Content, report, ct);
            if (options.DryRun) await transaction.RollbackAsync(ct);
            else await transaction.CommitAsync(ct);
        }
        catch (CatalogContentImportException error)
        {
            errorOutput.WriteLine($"ERROR: import rejected, nothing was written ({error.Problems.Count} problem(s)):");
            foreach (var problem in error.Problems) errorOutput.WriteLine($"  - {problem}");
            return 1;
        }
        catch (Exception error) when (!ct.IsCancellationRequested)
        {
            var postgres = error as PostgresException ?? error.InnerException as PostgresException;
            errorOutput.WriteLine(postgres?.SqlState == PostgresErrorCodes.LockNotAvailable
                ? "ERROR: could not lock the catalog tables within 15 seconds; another writer holds them. Nothing was written."
                : $"ERROR: import failed and was rolled back: {error.Message}");
            return 1;
        }

        report.Write(output, options);
        return 0;
    }

    private static async Task ApplyAsync(AppDbContext db, CatalogContent content, Report report, CancellationToken ct)
    {
        var problems = new List<string>();
        var pairs = await db.PlantDiseases.Include(p => p.Plant).Include(p => p.Disease).ToListAsync(ct);
        var tomato = new Dictionary<int, PlantDisease>();
        for (var i = 0; i < TomatoDiagnosisScope.Names.Count; i++)
        {
            var pair = pairs.SingleOrDefault(p => p.ClassIndex == i);
            if (pair == null || pair.ClassName != TomatoDiagnosisScope.Names[i])
                problems.Add($"plant_diseases has no row for class {i} '{TomatoDiagnosisScope.Names[i]}'.");
            else tomato[i] = pair;
        }

        var dbMedicines = await db.Medicines.Include(m => m.Uses).ToListAsync(ct);
        var dbDocuments = await db.KnowledgeDocuments.Include(d => d.PlantDiseases).ToListAsync(ct);
        report.Existing(tomato, dbMedicines, dbDocuments);

        Medicine? MatchMedicine(MedicineEntry entry)
        {
            var key = CatalogContentFile.MedicineKey(entry.ProductName, entry.ActiveIngredient);
            var matches = dbMedicines.Where(m => CatalogContentFile.MedicineKey(m.ProductName, m.ActiveIngredient) == key).ToList();
            if (matches.Count > 1) problems.Add($"medicine '{entry.ProductName}' matches {matches.Count} database rows.");
            return matches.Count == 1 ? matches[0] : null;
        }
        KnowledgeDocument? MatchDocument(DocumentEntry entry)
        {
            var matches = dbDocuments.Where(d => CatalogContentFile.TitleKey(d.Title) == CatalogContentFile.TitleKey(entry.Title)).ToList();
            if (matches.Count > 1) problems.Add($"document '{entry.Title}' matches {matches.Count} database rows.");
            return matches.Count == 1 ? matches[0] : null;
        }

        foreach (var entry in content.Diseases) report.Entry(entry.Review);
        foreach (var medicine in content.Medicines)
        {
            report.Entry(medicine.Review);
            foreach (var use in medicine.Uses) report.Entry(use.Review, indent: true);
        }
        foreach (var document in content.Documents) report.Entry(document.Review);
        if (problems.Count > 0) throw new CatalogContentImportException(problems);

        // Precondition: a medicine we are about to touch must not already be public with an unreviewed use.
        foreach (var entry in content.Medicines.Where(m => m.Review.Approved))
        {
            var medicine = MatchMedicine(entry);
            if (medicine is { IsPublic: true } && medicine.Uses.Any(u => !u.IsApproved || !u.IsLabelVerified))
                problems.Add($"medicine '{entry.ProductName}' is public but has a use that is not approved; fix or unpublish it before importing.");
        }
        // Precondition: an ambiguous title would otherwise fall through to "create" and add another duplicate.
        foreach (var entry in content.Documents.Where(d => d.Review.Approved)) MatchDocument(entry);
        foreach (var entry in content.Diseases.Where(d => d.Review.Approved && d.HasContent))
            if (tomato.TryGetValue(entry.ClassIndex, out var pair) && pairs.Count(p => p.DiseaseId == pair.DiseaseId) > 1)
                problems.Add($"disease '{entry.ClassName}' is shared with other plants; its content would overwrite theirs.");
        if (problems.Count > 0) throw new CatalogContentImportException(problems);

        // ---- Phase 1: content. Database triggers reset approval flags on content changes. ----
        var diseaseIds = new List<Guid>();
        foreach (var entry in content.Diseases.Where(d => d.Review.Approved))
        {
            var pair = tomato[entry.ClassIndex];
            var disease = pair.Disease;
            var label = $"disease {entry.ClassName}";
            var changed = Set(report, label, "description", disease.Description, entry.Description, v => disease.Description = v)
                | Set(report, label, "symptoms", disease.Symptoms, entry.Symptoms, v => disease.Symptoms = v)
                | Set(report, label, "treatment", disease.Treatment, entry.Treatment, v => disease.Treatment = v)
                | Set(report, label, "prevention", disease.Prevention, entry.Prevention, v => disease.Prevention = v);
            if (entry.ConditionType != null && disease.ConditionType != entry.ConditionType)
            {
                report.Change($"~ {label}.conditionType: '{disease.ConditionType}' -> '{entry.ConditionType}'");
                var others = pairs.Where(p => p.DiseaseId == disease.Id && p.Id != pair.Id).Select(p => p.Plant.Name).ToList();
                if (others.Count > 0) report.Shared($"{label} is shared; conditionType also changes for: {string.Join(", ", others)}");
                disease.ConditionType = entry.ConditionType;
                changed = true;
            }
            if (changed) disease.UpdatedAt = DateTime.UtcNow;
            if (entry.HasContent) diseaseIds.Add(disease.Id);
        }

        var documentIds = new List<(DocumentEntry Entry, Guid Id)>();
        foreach (var entry in content.Documents.Where(d => d.Review.Approved))
        {
            var label = $"document '{entry.Title}'";
            var wanted = entry.ClassNames.Select(name => tomato[Array.IndexOf(TomatoDiagnosisScope.Names.ToArray(), name)].Id).ToHashSet();
            var document = MatchDocument(entry);
            if (document == null)
            {
                document = new KnowledgeDocument { Title = entry.Title, Content = entry.Content, SourceUrl = entry.SourceUrl, IsActive = true };
                foreach (var id in wanted) document.PlantDiseases.Add(new KnowledgeDocumentPlantDisease { KnowledgeDocumentId = document.Id, PlantDiseaseId = id });
                db.KnowledgeDocuments.Add(document);
                report.Change($"+ create {label} linked to {string.Join(", ", entry.ClassNames)}");
            }
            else
            {
                Set(report, label, "title", document.Title, entry.Title, v => document.Title = v);
                Set(report, label, "content", document.Content, entry.Content, v => document.Content = v);
                Set(report, label, "sourceUrl", document.SourceUrl, entry.SourceUrl, v => document.SourceUrl = v);
                if (!document.IsActive) { report.Change($"~ {label}.isActive: False -> True"); document.IsActive = true; }
                foreach (var link in document.PlantDiseases.Where(l => !wanted.Contains(l.PlantDiseaseId)).ToList())
                {
                    report.Change($"- {label} unlink plant_disease {link.PlantDiseaseId}");
                    document.PlantDiseases.Remove(link);
                }
                foreach (var id in wanted.Where(id => document.PlantDiseases.All(l => l.PlantDiseaseId != id)))
                {
                    report.Change($"+ {label} link plant_disease {id}");
                    document.PlantDiseases.Add(new KnowledgeDocumentPlantDisease { KnowledgeDocumentId = document.Id, PlantDiseaseId = id });
                }
            }
            documentIds.Add((entry, document.Id));
        }

        var medicineIds = new List<(MedicineEntry Entry, Guid Id)>();
        foreach (var entry in content.Medicines.Where(m => m.Review.Approved))
        {
            var label = $"medicine '{entry.ProductName}'";
            var medicine = MatchMedicine(entry);
            if (medicine == null)
            {
                var packaging = MedicinePackagingReferences.Find(entry.ProductName);
                medicine = new Medicine
                {
                    ProductName = entry.ProductName, ActiveIngredient = entry.ActiveIngredient, TargetUse = entry.TargetUse,
                    ReferenceImageUrl = packaging?.ImageUrl, ReferenceImageSourceUrl = packaging?.SourceUrl,
                    SourceUrl = entry.SourceUrl, SafetyWarning = entry.SafetyWarning, LabelReference = entry.LabelReference,
                    IsActive = true, IsApproved = false, IsPublic = false
                };
                db.Medicines.Add(medicine);
                report.Change($"+ create {label} ({entry.ActiveIngredient}), private until its uses are approved");
            }
            else
            {
                Set(report, label, "productName", medicine.ProductName, entry.ProductName, v => medicine.ProductName = v);
                Set(report, label, "activeIngredient", medicine.ActiveIngredient, entry.ActiveIngredient, v => medicine.ActiveIngredient = v);
                Set(report, label, "targetUse", medicine.TargetUse, entry.TargetUse, v => medicine.TargetUse = v);
                Set(report, label, "sourceUrl", medicine.SourceUrl, entry.SourceUrl, v => medicine.SourceUrl = v);
                Set(report, label, "safetyWarning", medicine.SafetyWarning, entry.SafetyWarning, v => medicine.SafetyWarning = v);
                Set(report, label, "labelReference", medicine.LabelReference, entry.LabelReference, v => medicine.LabelReference = v);
                if (!medicine.IsActive) { report.Change($"~ {label}.isActive: False -> True"); medicine.IsActive = true; }
            }
            // A use is written only when both it and its parent medicine are approved.
            foreach (var useEntry in entry.Uses.Where(u => u.Review.Approved))
            {
                var pair = tomato[useEntry.ClassIndex];
                var use = medicine.Uses.SingleOrDefault(u => u.PlantDiseaseId == pair.Id);
                if (use == null)
                {
                    medicine.Uses.Add(new MedicineUse { MedicineId = medicine.Id, PlantDiseaseId = pair.Id, LabelDirections = useEntry.LabelDirections });
                    report.Change($"+ create use of {label} on {useEntry.ClassName}");
                }
                else Set(report, $"{label} use {useEntry.ClassName}", "labelDirections", use.LabelDirections, useEntry.LabelDirections, v => use.LabelDirections = v);
            }
            medicineIds.Add((entry, medicine.Id));
        }

        foreach (var (entry, _) in medicineIds)
            foreach (var useEntry in entry.Uses.Where(u => u.Review.Approved))
            {
                var disease = tomato[useEntry.ClassIndex].Disease;
                var condition = content.Diseases.FirstOrDefault(d => d.ClassName == useEntry.ClassName && d.Review.Approved)?.ConditionType ?? disease.ConditionType;
                if (condition != "Disease")
                    report.Warn($"{entry.ProductName} on {useEntry.ClassName}: disease condition is '{condition}'; recommendations require 'Disease'.");
            }

        await db.SaveChangesAsync(ct);
        db.ChangeTracker.Clear();

        // ---- Phase 2: approval flags, set after the triggers have fired. ----
        var approvedDiseases = await db.Diseases.Where(d => diseaseIds.Contains(d.Id)).ToListAsync(ct);
        foreach (var disease in approvedDiseases.Where(d => !d.IsContentApproved))
        {
            disease.IsContentApproved = true;
            report.Change($"~ disease {disease.Name}.isContentApproved: False -> True");
        }

        var documentIdList = documentIds.Select(x => x.Id).ToList();
        var docs = await db.KnowledgeDocuments.Where(d => documentIdList.Contains(d.Id)).ToListAsync(ct);
        foreach (var document in docs.Where(d => !d.IsApproved || !d.IsPublic))
        {
            document.IsApproved = true;
            document.IsPublic = true;
            report.Change($"~ document '{document.Title}': approved and public");
        }

        var medicineIdList = medicineIds.Select(x => x.Id).ToList();
        var meds = await db.Medicines.Include(m => m.Uses).Where(m => medicineIdList.Contains(m.Id)).ToListAsync(ct);
        foreach (var (entry, id) in medicineIds)
        {
            var medicine = meds.Single(m => m.Id == id);
            var label = $"medicine '{entry.ProductName}'";
            var approvedUses = entry.Uses.Where(u => u.Review.Approved).ToDictionary(u => tomato[u.ClassIndex].Id);
            foreach (var use in medicine.Uses)
            {
                if (!approvedUses.TryGetValue(use.PlantDiseaseId, out var file) || use.LabelDirections != file.LabelDirections) continue;
                if (use.IsApproved && use.IsLabelVerified) continue;
                use.IsApproved = true;
                use.IsLabelVerified = true;
                report.Change($"~ {label} use {file.ClassName}: label verified and approved");
            }
            if (!medicine.IsApproved)
            {
                medicine.IsApproved = true;
                report.Change($"~ {label}.isApproved: False -> True");
            }

            var everyUseApproved = medicine.Uses.Count > 0 && medicine.Uses.All(u => u.IsApproved && u.IsLabelVerified);
            var everyUseMatches = medicine.Uses.All(u => approvedUses.TryGetValue(u.PlantDiseaseId, out var f) && f.LabelDirections == u.LabelDirections);
            if (!medicine.IsPublic && everyUseApproved && everyUseMatches)
            {
                medicine.IsPublic = true;
                report.Change($"~ {label}.isPublic: False -> True");
            }
            else if (medicine.IsPublic && !everyUseApproved)
            {
                medicine.IsPublic = false;
                report.Change($"~ {label}.isPublic: True -> False (a use is no longer approved)");
            }
            else if (!medicine.IsPublic)
                report.Warn($"{label} stays private: " + (!everyUseApproved ? "not every use is approved." : "a database use is not covered by an approved entry."));
        }
        await db.SaveChangesAsync(ct);
    }

    private static bool Set(Report report, string label, string field, string? current, string? wanted, Action<string> apply)
    {
        if (wanted == null || current == wanted) return false;
        report.Change($"~ {label}.{field}: '{Short(current)}' -> '{Short(wanted)}'");
        apply(wanted);
        return true;
    }

    private static string Short(string? value)
    {
        var text = (value ?? "").ReplaceLineEndings(" ");
        return text.Length <= 60 ? text : text[..60] + "...";
    }

    private sealed class Report
    {
        private readonly List<string> existing = [], entries = [], changes = [], shared = [], warnings = [];
        private int approved, pending;

        public void Change(string line) => changes.Add(line);
        public void Shared(string line) => shared.Add(line);
        public void Warn(string line) => warnings.Add(line);

        public void Entry(EntryReview review, bool indent = false)
        {
            if (review.Approved) approved++; else pending++;
            var state = review.Approved ? "APPROVED" : $"PENDING ({review.PendingReason})";
            entries.Add($"{(indent ? "    " : "  ")}{state} {review.Kind} [{review.Key}] hash={review.Hash}");
        }

        public void Existing(Dictionary<int, PlantDisease> tomato, List<Medicine> medicines, List<KnowledgeDocument> documents)
        {
            foreach (var (index, pair) in tomato.OrderBy(p => p.Key))
                existing.Add($"  {index} {pair.ClassName}: pairActive={pair.IsActive} condition={pair.Disease.ConditionType} " +
                    $"contentApproved={pair.Disease.IsContentApproved} medicineUses={medicines.Count(m => m.Uses.Any(u => u.PlantDiseaseId == pair.Id))} " +
                    $"documents={documents.Count(d => d.PlantDiseases.Any(l => l.PlantDiseaseId == pair.Id))}");
        }

        public void Write(TextWriter output, CatalogContentImportOptions options)
        {
            output.WriteLine($"Catalog content import ({(options.DryRun ? "dry-run, rolled back" : "committed")}): {options.Path}");
            output.WriteLine("Existing tomato pairs:");
            existing.ForEach(output.WriteLine);
            output.WriteLine("Entries:");
            entries.ForEach(output.WriteLine);
            output.WriteLine("Changes:");
            if (changes.Count == 0) output.WriteLine("  (none)");
            changes.ForEach(line => output.WriteLine($"  {line}"));
            if (shared.Count > 0) { output.WriteLine("Shared rows:"); shared.ForEach(line => output.WriteLine($"  {line}")); }
            if (warnings.Count > 0) { output.WriteLine("Warnings:"); warnings.ForEach(line => output.WriteLine($"  {line}")); }
            output.WriteLine($"Summary: {approved} approved, {pending} pending, {changes.Count} changes.");
        }
    }
}

public sealed class CatalogContentImportException(IReadOnlyList<string> problems) : Exception(string.Join("; ", problems))
{
    public IReadOnlyList<string> Problems { get; } = problems;
}
