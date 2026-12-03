using Asset.Domain.Models;
using Shared.Application.Abstractions;

namespace Asset.Application.Interfaces.Repository
{
    public interface IAuditTrailRepository : IGenericRepository<AuditTrail>
    {
        // Pages distinct OperationIds of the filtered rows, newest first.
        Task<(int Total, List<Guid> OperationIds)> PageOperationsAsync(IQueryable<AuditTrail> filtered, int pageIndex, int pageSize);
    }
}
