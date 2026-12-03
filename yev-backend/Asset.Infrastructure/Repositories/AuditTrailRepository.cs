using Asset.Application.Interfaces.Repository;
using Asset.Domain.Models;
using Asset.Infrastructure.Context;
using Microsoft.EntityFrameworkCore;
using Shared.Infrastructure.Repositories;

namespace Asset.Infrastructure.Repositories
{
    public class AuditTrailRepository : GenericRepository<AuditTrail, AssetDbContext>, IAuditTrailRepository
    {
        public AuditTrailRepository(AssetDbContext dbContext) : base(dbContext)
        {
        }

        public async Task<(int Total, List<Guid> OperationIds)> PageOperationsAsync(IQueryable<AuditTrail> filtered, int pageIndex, int pageSize)
        {
            var operations = filtered.GroupBy(a => a.OperationId).Select(g => new { Id = g.Key, At = g.Max(a => a.ChangedAt) });
            var total = await operations.CountAsync();
            var ids = await operations.OrderByDescending(o => o.At).Skip((pageIndex - 1) * pageSize).Take(pageSize).Select(o => o.Id).ToListAsync();
            return (total, ids);
        }
    }
}
